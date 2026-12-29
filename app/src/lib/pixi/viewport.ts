import { Container, Point, Rectangle } from "pixi.js";
import type { ContainerChild, DestroyOptions, FederatedPointerEvent } from "pixi.js";

import type { GuideAxis } from "~/lib/pattern/";
import { ToolEvent, WheelAction } from "~/lib/types/";
import type {
  Modifiers,
  RulerEventDetail,
  ToolEventDetail,
  TransformEventDetail,
  ViewportOptions,
  ZoomState,
} from "~/lib/types/";

import { MIN_SCALE, MAX_SCALE, DEFAULT_CONTAINER_OPTIONS } from "./constants.ts";
import { getMouseButtons, mod1, mod2, mod3 } from "./utils/index.ts";

const WHEEL_ZOOM_FACTOR = 0.1;
const LONG_PRESS_MS = 500;
/** How far (in pixels) the wheel must be turned to make a step: less than a notch, but more than a jitter of a smooth wheel. */
const WHEEL_STEP_DELTA = 30;

// The bits of the mouse buttons in `MouseEvent.buttons`.
const LEFT_BUTTON = 1;
const RIGHT_BUTTON = 2;
const MIDDLE_BUTTON = 4;

interface PinchState {
  lastDistance: number;
  lastMidpoint: Point;
}

interface TouchState {
  readonly activeTouches: Map<number, Point>;

  gestureMode?: "draw" | "pinch";
  pinchState?: PinchState;

  drawPending: boolean;
  longPressTimer?: ReturnType<typeof setTimeout>;
}

/**
 * The main viewport for the pattern editor.
 *
 * It is responsible for handling user input and managing the view of the pattern.
 *
 * ## Interaction Model
 *
 * ### Mouse
 *
 * - Left drag -> main action (e.g., draw).
 * - Alt + left drag -> anti-action (e.g., erase).
 * - Right drag -> anti-action (erase), followed by a release.
 * - Space + left drag, or middle drag -> pan.
 * - Ctrl + right click -> the context menu.
 * - Wheel -> zoom (or scroll, depending on the `wheelAction`); `Alt` key swaps the two.
 * - Ctrl + wheel -> a "wheel step" (switches colors), if the pattern is editable.
 * - Shift + wheel -> a "tool step" (switches tools of the quick access panel), if the pattern is editable.
 * - Drag on a ruler -> a "ruler" event (places guides), if the pattern is editable.
 *
 * ### Touch
 *
 * - One finger tap -> main action + release (single stitch).
 * - One finger drag -> main action (draw in a row).
 * - One finger long-press (≥ 500 ms without movement) -> prevented (no stitch placed).
 * - Two fingers -> pan + pinch-zoom; any in-progress single-finger draw is canceled first.
 *
 * Touch always uses the main action.
 * The anti-action (e.g., erase) is not reachable via touch because there is no keyboard on mobile---users must switch to the eraser tool through the UI.
 */
export class PatternViewport extends Container {
  private domElement!: HTMLElement;

  wheelAction = WheelAction.Zoom;

  /** Whether to handle the rulers and the wheel with `Ctrl` or `Shift`. */
  editable = false;
  /** Finds the ruler under a point given in pattern coordinates. */
  findRulerAt?: (point: Point) => GuideAxis | undefined;

  screenWidth = window.innerWidth;
  screenHeight = window.innerHeight;

  patternWidth = this.screenWidth;
  patternHeight = this.screenHeight;

  private startPoint?: Point;

  /** Whether the `Space` key is held, so a left drag pans the canvas instead of drawing. */
  private isSpacePressed = false;
  /**
   * The mouse gesture in progress: what it does and the `buttons` bit of the mouse button that started it.
   * Pressing or releasing other buttons in the middle of a gesture doesn't affect it.
   */
  private mouseGesture?:
    | { kind: "tool" | "pan"; button: number }
    | { kind: "ruler"; button: number; axis: GuideAxis; erase: boolean };
  /**
   * Whether the `Ctrl` key is really held.
   * Browsers report pinching a touchpad as turning the wheel with `Ctrl`, but it must still zoom.
   */
  private isCtrlPressed = false;
  private wheelDelta = 0;
  /** Whether the pointer is over the canvas. `Space` is intercepted only then, so it keeps working elsewhere. */
  private isPointerOver = false;

  private touch: TouchState = {
    activeTouches: new Map(),
    drawPending: false,
  };

  /**
   * The content container for the pattern viewport.
   * It holds all the elements added to the viewport.
   */
  private content = new Container({ label: "Pattern Viewport Content", interactiveChildren: true });

  constructor() {
    super({
      ...DEFAULT_CONTAINER_OPTIONS,
      label: "Pattern Viewport",
      eventMode: "static",
      interactiveChildren: true,
    });
    // The default options also set `interactive: false`, which Pixi.js turns into `eventMode: "passive"`
    // once its events module is loaded (i.e. for every canvas created after the first one), so the viewport would ignore the pointer.
    this.eventMode = "static";
    this.addChildAt(this.content, 0);
  }

  /**
   * Initializes the pattern viewport.
   * @param domElement The Canvas DOM element.
   * It is used for handling some user input events.
   * @param options The options to use for the viewport.
   */
  init(domElement: HTMLElement, options?: ViewportOptions) {
    this.domElement = domElement;

    if (options?.wheelAction) this.wheelAction = options.wheelAction;

    this.on("pointerdown", this.handlePointerDown, this);
    this.on("pointermove", this.handlePointerMove, this);
    this.on("pointerup", this.handlePointerUp, this);
    this.on("pointerupoutside", this.handlePointerUp, this);
    this.on("pointercancel", this.handlePointerUp, this);

    this.handleWheel = this.handleWheel.bind(this);
    this.domElement.addEventListener("wheel", this.handleWheel, { passive: false, capture: true });

    this.handleContextMenu = this.handleContextMenu.bind(this);
    this.domElement.addEventListener("contextmenu", this.handleContextMenu, { capture: true });

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleWindowBlur = this.handleWindowBlur.bind(this);
    this.handlePointerEnter = this.handlePointerEnter.bind(this);
    this.handlePointerLeave = this.handlePointerLeave.bind(this);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleWindowBlur);
    this.domElement.addEventListener("pointerenter", this.handlePointerEnter);
    this.domElement.addEventListener("pointerleave", this.handlePointerLeave);
  }

  override destroy(options?: DestroyOptions): void {
    this.off("pointerdown", this.handlePointerDown, this);
    this.off("pointermove", this.handlePointerMove, this);
    this.off("pointerup", this.handlePointerUp, this);
    this.off("pointerupoutside", this.handlePointerUp, this);
    this.off("pointercancel", this.handlePointerUp, this);

    this.domElement.removeEventListener("wheel", this.handleWheel, { capture: true });
    this.domElement.removeEventListener("contextmenu", this.handleContextMenu, { capture: true });

    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleWindowBlur);
    this.domElement.removeEventListener("pointerenter", this.handlePointerEnter);
    this.domElement.removeEventListener("pointerleave", this.handlePointerLeave);

    clearTimeout(this.touch.longPressTimer);

    super.destroy(options);
  }

  /**
   * Resizes the screen area. What was in its center stays there.
   * @param width The new width of the screen.
   * @param height The new height of the screen.
   */
  resizeScreen(width: number, height: number) {
    const offset = new Point((width - this.screenWidth) / 2, (height - this.screenHeight) / 2);
    this.screenWidth = width;
    this.screenHeight = height;
    this.hitArea = this.boundsArea = new Rectangle(0, 0, width, height);
    if (this.content.children.length && (offset.x || offset.y)) this.moveBy(offset);
  }

  /**
   * Resizes the pattern area.
   * @param width The new width of the pattern.
   * @param height The new height of the pattern.
   */
  resizePattern(width: number, height: number) {
    this.patternWidth = width;
    this.patternHeight = height;
  }

  // Override the `addChild` method to add children to the content container, but not the viewport itself.
  override addChild<U extends ContainerChild[]>(...children: U): U[0] {
    return this.content.addChild(...children);
  }

  // Override the `removeChildren` method to remove children from the content container, but not the viewport itself.
  override removeChildren(beginIndex?: number, endIndex?: number): ContainerChild[] {
    return this.content.removeChildren(beginIndex, endIndex);
  }

  /** The width of the pattern in screen coordinates. */
  get patternScreenWidth() {
    return this.screenWidth / this.content.scale.x;
  }

  /** The height of the pattern in screen coordinates. */
  get patternScreenHeight() {
    return this.screenHeight / this.content.scale.y;
  }

  /** Checks if the given point is within the pattern bounds. */
  containsPoint({ x, y }: Point) {
    return x >= 0 && y >= 0 && x <= this.patternWidth && y <= this.patternHeight;
  }

  /**
   * Moves the content by the given point.
   * @param point The point to move by.
   */
  moveBy(point: Point) {
    this.content.position.x += point.x;
    this.content.position.y += point.y;
    this.emitTransformEvent();
  }

  /** Moves the content to the center of the viewport. */
  moveToCenter() {
    this.content.position.x = (this.patternScreenWidth / 2 - this.patternWidth / 2) * this.content.scale.x;
    this.content.position.y = (this.patternScreenHeight / 2 - this.patternHeight / 2) * this.content.scale.y;
    this.emitTransformEvent();
  }

  /** Sets the zoom level of the viewport. */
  setZoom(zoom: ZoomState) {
    switch (zoom) {
      case "fit": {
        this.fit();
        break;
      }
      case "fit-width": {
        this.fitWidth();
        break;
      }
      case "fit-height": {
        this.fitHeight();
        break;
      }
      default: {
        const position = this.content.position.clone();

        const beforeTransform = this.content.toLocal(position);
        this.clampZoom(zoom);
        const afterTransform = this.content.toLocal(position);

        this.position.x += (afterTransform.x - beforeTransform.x) * this.content.scale.x;
        this.position.y += (afterTransform.y - beforeTransform.y) * this.content.scale.y;

        this.emitTransformEvent();
      }
    }
  }

  /** Fits the content to the viewport. */
  fit() {
    const scaleX = this.screenWidth / this.patternWidth;
    const scaleY = this.screenHeight / this.patternHeight;

    this.clampZoom(Math.min(scaleX, scaleY));
    this.moveToCenter();

    this.emitTransformEvent();
  }

  /** Fits the content to the width of the viewport. */
  fitWidth() {
    const scale = this.screenWidth / this.patternWidth;

    this.clampZoom(scale);
    this.moveToCenter();

    this.emitTransformEvent();
  }

  /** Fits the content to the height of the viewport. */
  fitHeight() {
    const scale = this.screenHeight / this.patternHeight;

    this.clampZoom(scale);
    this.moveToCenter();

    this.emitTransformEvent();
  }

  private handlePointerDown(e: FederatedPointerEvent) {
    if (e.pointerType === "touch") this.handleTouchDown(e);
    else this.handleMouseDown(e);
  }

  private handlePointerMove(e: FederatedPointerEvent) {
    if (e.pointerType === "touch") this.handleTouchMove(e);
    else this.handleMouseMove(e);
  }

  private handlePointerUp(e: FederatedPointerEvent) {
    if (e.pointerType === "touch") this.handleTouchUp(e);
    else this.handleMouseUp(e);
  }

  private handleMouseDown(e: FederatedPointerEvent) {
    // Another button is pressed in the middle of a gesture: ignore it.
    // (If the gesture's button is not pressed anymore, its release was lost, so start a new gesture.)
    if (this.mouseGesture && (e.buttons & this.mouseGesture.button) !== 0) return;
    this.mouseGesture = undefined;
    this.startPoint = undefined;

    const buttons = getMouseButtons(e);
    if (buttons.middle || (buttons.left && this.isSpacePressed)) {
      this.mouseGesture = { kind: "pan", button: buttons.middle ? MIDDLE_BUTTON : LEFT_BUTTON };
      this.updatePanCursor();
      return;
    }

    // `Ctrl` + right click opens the context menu.
    if (buttons.right && mod1(e)) return;
    if (!buttons.left && !buttons.right) return;

    const ruler = this.rulerUnder(e);
    if (ruler) {
      this.mouseGesture = {
        kind: "ruler",
        button: buttons.left ? LEFT_BUTTON : RIGHT_BUTTON,
        axis: ruler,
        erase: buttons.right || mod3(e),
      };
      this.emitRulerEvent("press", e);
      return;
    }

    this.mouseGesture = { kind: "tool", button: buttons.left ? LEFT_BUTTON : RIGHT_BUTTON };
    this.startPoint = this.content.toLocal(e.global);
    this.emitMouseToolEvent(e);
  }

  private handleMouseMove(e: FederatedPointerEvent) {
    this.isCtrlPressed = mod1(e);
    if (this.mouseGesture?.kind === "pan") this.moveBy(e.movement);
    else if (this.mouseGesture?.kind === "tool") this.emitMouseToolEvent(e);
    else if (this.mouseGesture?.kind === "ruler") this.emitRulerEvent("drag", e);
    else this.updateRulerCursor(this.rulerUnder(e));
  }

  private handleMouseUp(e: FederatedPointerEvent) {
    const gesture = this.mouseGesture;
    if (!gesture) return;

    // Finish the gesture only when its own button is released.
    const released = (e.buttons & gesture.button) === 0;
    if (!released) return;

    if (gesture.kind === "tool") this.emitToolEvent(ToolEvent.ToolRelease, e);
    else if (gesture.kind === "ruler") this.emitRulerEvent(e.type === "pointercancel" ? "cancel" : "release", e);

    this.mouseGesture = undefined;
    this.startPoint = undefined;
    this.updatePanCursor();
  }

  /**
   * Emits the tool event of the current mouse gesture:
   * the left button draws (or erases with `Alt`), the right button always erases.
   */
  private emitMouseToolEvent(e: FederatedPointerEvent) {
    const erase = this.mouseGesture?.button === RIGHT_BUTTON || mod3(e);
    this.emitToolEvent(erase ? ToolEvent.ToolAntiAction : ToolEvent.ToolMainAction, e);
  }

  private rulerUnder(e: FederatedPointerEvent) {
    return this.editable ? this.findRulerAt?.(this.content.toLocal(e.global)) : undefined;
  }

  private emitRulerEvent(phase: RulerEventDetail["phase"], e: FederatedPointerEvent) {
    if (this.mouseGesture?.kind !== "ruler") return;
    const { axis, erase } = this.mouseGesture;
    const point = this.content.toLocal(e.global);
    const position = axis === "vertical" ? point.x : point.y;
    const detail: RulerEventDetail = { phase, axis, position, scale: this.content.scale.x, erase };
    this.emit(ToolEvent.Ruler, detail);
  }

  /** The cursor itself is set in CSS by the `data-ruler` attribute of the canvas element. */
  private updateRulerCursor(axis: GuideAxis | undefined) {
    if (axis) this.domElement.dataset.ruler = axis;
    else delete this.domElement.dataset.ruler;
  }

  private handleTouchDown(e: FederatedPointerEvent) {
    this.touch.activeTouches.set(e.pointerId, e.global.clone());
    switch (this.touch.activeTouches.size) {
      case 1: {
        this.touch.gestureMode = "draw";
        this.startPoint = this.content.toLocal(e.global);

        this.touch.drawPending = true;
        this.touch.longPressTimer = setTimeout(() => {
          // Long press: cancel draw without placing a stitch.
          this.touch.drawPending = false;
          this.startPoint = undefined;
        }, LONG_PRESS_MS);

        break;
      }

      case 2: {
        clearTimeout(this.touch.longPressTimer);
        this.touch.longPressTimer = undefined;

        if (this.touch.gestureMode === "draw") {
          // Draw was committed via movement before the second finger arrived; close it.
          if (!this.touch.drawPending) this.emitToolEvent(ToolEvent.ToolRelease, e);

          this.touch.drawPending = false;
          this.startPoint = undefined;
        }

        this.touch.gestureMode = "pinch";
        this.touch.pinchState = this.computePinchState();

        break;
      }
    }
  }

  private handleTouchMove(e: FederatedPointerEvent) {
    if (!this.touch.activeTouches.has(e.pointerId)) return;
    this.touch.activeTouches.set(e.pointerId, e.global.clone());
    switch (this.touch.gestureMode) {
      case "draw": {
        // First movement: commit to drawing and cancel the long-press guard.
        if (this.touch.drawPending) {
          clearTimeout(this.touch.longPressTimer);
          this.touch.longPressTimer = undefined;
          this.touch.drawPending = false;
        }

        this.emitToolEvent(ToolEvent.ToolMainAction, e);

        break;
      }

      case "pinch": {
        if (this.touch.activeTouches.size !== 2 || this.touch.pinchState === undefined) return;

        const { lastDistance, lastMidpoint } = this.touch.pinchState;
        this.touch.pinchState = this.computePinchState();

        this.moveBy(
          new Point(
            this.touch.pinchState.lastMidpoint.x - lastMidpoint.x,
            this.touch.pinchState.lastMidpoint.y - lastMidpoint.y,
          ),
        );

        if (lastDistance > 0) {
          this.zoomAt(
            this.content.scale.x * (this.touch.pinchState.lastDistance / lastDistance),
            this.touch.pinchState.lastMidpoint,
          );
        }

        break;
      }
    }
  }

  private handleTouchUp(e: FederatedPointerEvent) {
    if (this.touch.gestureMode === "draw") {
      clearTimeout(this.touch.longPressTimer);
      this.touch.longPressTimer = undefined;

      // Skip when cancelled before any draw event was emitted (no transaction to close).
      if (e.type !== "pointercancel" || !this.touch.drawPending) {
        // Quick tap without movement: place a single stitch.
        if (this.touch.drawPending) this.emitToolEvent(ToolEvent.ToolMainAction, e);
        this.emitToolEvent(ToolEvent.ToolRelease, e);
      }

      this.touch.drawPending = false;
      this.startPoint = undefined;
      this.touch.gestureMode = undefined;
    }

    this.touch.activeTouches.delete(e.pointerId);

    if (this.touch.gestureMode === "pinch") {
      if (this.touch.activeTouches.size <= 1) this.touch.pinchState = undefined;
      if (this.touch.activeTouches.size === 0) this.touch.gestureMode = undefined;
    }
  }

  private computePinchState(): PinchState {
    const [p1, p2] = this.touch.activeTouches.values();
    if (!p1 || !p2) return { lastDistance: 0, lastMidpoint: new Point() };

    return {
      lastDistance: Math.hypot(p2.x - p1.x, p2.y - p1.y),
      lastMidpoint: new Point((p1.x + p2.x) / 2, (p1.y + p2.y) / 2),
    };
  }

  /**
   * Emits a tool event with the current pointer information.
   *
   * @param type - The type of the event to emit.
   * @param event - The original pointer event.
   */
  private emitToolEvent(type: ToolEvent, event: FederatedPointerEvent) {
    if (this.startPoint === undefined) return;
    const point = this.content.toLocal(event.global);
    const modifiers: Modifiers = {
      mod1: mod1(event),
      mod2: mod2(event),
      mod3: mod3(event),
    };
    const detail: ToolEventDetail = { event, modifiers, start: this.startPoint, end: point };
    this.emit(type, detail);
  }

  /** Emits a transform event with the current scale and bounds. */
  private emitTransformEvent() {
    const detail: TransformEventDetail = {
      scale: this.content.scale.x,
      bounds: this.content.getBounds(),
    };
    this.emit(ToolEvent.Transform, detail);
  }

  private handleWheel(e: WheelEvent) {
    e.preventDefault();

    if (this.editable && this.isCtrlPressed && mod1(e)) {
      this.handleWheelStep(e, ToolEvent.WheelStep);
      return;
    }
    if (this.editable && mod2(e) && !mod1(e) && !mod3(e)) {
      // A gesture must be finished by the tool which started it.
      if (!this.mouseGesture) this.handleWheelStep(e, ToolEvent.ToolStep);
      return;
    }

    // We use the mod3 to switch between scroll and zoom actions.
    const altWheelAction = this.wheelAction === WheelAction.Scroll ? WheelAction.Zoom : WheelAction.Scroll;
    const actualWheelAction = mod3(e) ? altWheelAction : this.wheelAction;

    if (actualWheelAction === WheelAction.Scroll) this.handleWheelScroll(e);
    else this.handleWheelZoom(e);
  }

  private handleWheelStep(e: WheelEvent, type: ToolEvent.WheelStep | ToolEvent.ToolStep) {
    // Browsers turn the wheel sideways while `Shift` is held.
    const delta = e.deltaY || e.deltaX;
    // Start over when the direction changes.
    if (Math.sign(delta) !== Math.sign(this.wheelDelta)) this.wheelDelta = 0;
    this.wheelDelta += delta;
    if (Math.abs(this.wheelDelta) < WHEEL_STEP_DELTA) return;
    this.emit(type, this.wheelDelta > 0 ? 1 : -1);
    this.wheelDelta = 0;
  }

  private handleWheelScroll(e: WheelEvent) {
    const isTouchpad = Math.abs(e.deltaX) !== 0;
    if (isTouchpad) {
      this.content.position.x -= e.deltaX;
      this.content.position.y -= e.deltaY;
    } else {
      if (mod2(e)) this.content.position.x -= e.deltaY;
      else this.content.position.y -= e.deltaY;
    }

    this.emitTransformEvent();
  }

  private handleWheelZoom(e: WheelEvent) {
    // Prevent zoom on a little scroll.
    if (Math.abs(e.deltaY) < 2) return;

    const delta = 1 - (e.deltaY > 0 ? WHEEL_ZOOM_FACTOR : -WHEEL_ZOOM_FACTOR);
    this.zoomAt(this.content.scale.x * delta, new Point(e.offsetX, e.offsetY));
  }

  private zoomAt(scale: number, anchor: Point) {
    const before = this.content.toLocal(anchor);
    this.clampZoom(scale);
    const after = this.content.toLocal(anchor);

    this.content.position.x += (after.x - before.x) * this.content.scale.x;
    this.content.position.y += (after.y - before.y) * this.content.scale.y;

    this.emitTransformEvent();
  }

  private handleContextMenu(e: MouseEvent) {
    // The right button erases; the context menu opens only with `Ctrl`.
    const buttons = getMouseButtons(e);
    if (buttons.right && !mod1(e)) e.preventDefault();
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (e.key === "Control") this.isCtrlPressed = true;
    if (e.code !== "Space" || isEditableTarget(e.target)) return;
    // Intercept `Space` only over the canvas, so it still presses focused buttons elsewhere.
    if (!this.isPointerOver && this.mouseGesture?.kind !== "pan") return;

    // Prevent pressing a focused button or scrolling the page.
    e.preventDefault();
    if (this.isSpacePressed) return;
    this.isSpacePressed = true;
    this.updatePanCursor();
  }

  private handleKeyUp(e: KeyboardEvent) {
    if (e.key === "Control") this.isCtrlPressed = false;
    if (e.code !== "Space" || !this.isSpacePressed) return;
    e.preventDefault();
    this.isSpacePressed = false;
    this.updatePanCursor();
  }

  private handleWindowBlur() {
    this.isCtrlPressed = false;
    this.isSpacePressed = false;
    this.updatePanCursor();
  }

  private handlePointerEnter() {
    this.isPointerOver = true;
  }

  private handlePointerLeave() {
    this.isPointerOver = false;
    this.updateRulerCursor(undefined);
  }

  /**
   * Shows the "grab" cursor while `Space` is held and the "grabbing" cursor while panning.
   * The cursor itself is set in CSS by the `data-pan` attribute of the canvas element.
   */
  private updatePanCursor() {
    if (this.mouseGesture?.kind === "pan") this.domElement.dataset.pan = "active";
    else if (this.isSpacePressed) this.domElement.dataset.pan = "ready";
    else delete this.domElement.dataset.pan;
  }

  /**
   * Clamps the zoom level to the defined min and max scale and sets it.
   * @param value The zoom level to set. Defaults to the current content scale.
   */
  private clampZoom(value = this.content.scale.x) {
    const scale = Math.min(Math.max(value, MIN_SCALE), MAX_SCALE);
    this.content.scale.set(scale);
  }
}

/** Whether the keyboard event target accepts text input, so `Space` types a space there. */
function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "range", "color", "file", "submit", "reset", "image"].includes(target.type);
  }
  return false;
}
