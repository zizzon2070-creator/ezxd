/**
 * Unified Input Hub separating continuous `held` inputs from edge-triggered `justPressed`
 * actions with input buffering, window blur/visibilitychange key clearing,
 * and live ResizeObserver screen-to-world projection.
 */

import type { Vector2 } from '../types';

export type ActionName =
  | 'dash'
  | 'skill'
  | 'pause'
  | 'mute'
  | 'autoAim'
  | 'restart'
  | 'draft1'
  | 'draft2'
  | 'draft3';

const BUFFER_WINDOW_SEC = 0.13;

export class GameInputHub {
  private heldKeys = new Set<string>();
  private justPressedBuffers = new Map<ActionName, number>();
  public mouseScreen: Vector2 = { x: 0, y: 0 };
  public mouseDown = false;
  public canvasRect: { left: number; top: number; width: number; height: number } = {
    left: 0,
    top: 0,
    width: 1440,
    height: 900,
  };

  // Virtual joystick support for touch devices
  public touchMoveVector: Vector2 = { x: 0, y: 0 };
  public touchActive = false;

  private element: HTMLElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private onKeyDown = (e: KeyboardEvent): void => {
    // Ignore typing inside input/textarea elements (e.g. Oracle chat)
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }

    const code = e.code;
    const isRepeat = e.repeat;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    this.heldKeys.add(code);

    if (!isRepeat) {
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.justPressedBuffers.set('dash', BUFFER_WINDOW_SEC);
      } else if (code === 'KeyQ' || code === 'KeyE') {
        this.justPressedBuffers.set('skill', BUFFER_WINDOW_SEC);
      } else if (code === 'Escape' || code === 'KeyP') {
        this.justPressedBuffers.set('pause', BUFFER_WINDOW_SEC);
      } else if (code === 'KeyM') {
        this.justPressedBuffers.set('mute', BUFFER_WINDOW_SEC);
      } else if (code === 'KeyF') {
        this.justPressedBuffers.set('autoAim', BUFFER_WINDOW_SEC);
      } else if (code === 'KeyR') {
        this.justPressedBuffers.set('restart', BUFFER_WINDOW_SEC);
      } else if (code === 'Digit1') {
        this.justPressedBuffers.set('draft1', BUFFER_WINDOW_SEC);
      } else if (code === 'Digit2') {
        this.justPressedBuffers.set('draft2', BUFFER_WINDOW_SEC);
      } else if (code === 'Digit3') {
        this.justPressedBuffers.set('draft3', BUFFER_WINDOW_SEC);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    this.mouseScreen.x = e.clientX;
    this.mouseScreen.y = e.clientY;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseDown = true;
      this.mouseScreen.x = e.clientX;
      this.mouseScreen.y = e.clientY;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  };

  private onClearInputs = (): void => {
    this.heldKeys.clear();
    this.mouseDown = false;
    this.touchActive = false;
    this.touchMoveVector.x = 0;
    this.touchMoveVector.y = 0;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.onClearInputs();
    }
  };

  public attach(canvas: HTMLElement): void {
    this.detach();
    this.element = canvas;
    this.updateRect();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.updateRect());
      this.resizeObserver.observe(canvas);
    }

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onClearInputs);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onClearInputs);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.element = null;
  }

  public updateRect(): void {
    if (!this.element) return;
    const rect = this.element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.canvasRect = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      };
    }
  }

  public clearHeld(): void {
    this.heldKeys.clear();
    this.mouseDown = false;
    this.justPressedBuffers.clear();
  }

  public triggerAction(action: ActionName): void {
    this.justPressedBuffers.set(action, BUFFER_WINDOW_SEC);
  }

  public consumeAction(action: ActionName): boolean {
    const ttl = this.justPressedBuffers.get(action);
    if (ttl !== undefined && ttl > 0) {
      this.justPressedBuffers.delete(action);
      return true;
    }
    return false;
  }

  public tickBuffers(dt: number): void {
    for (const [action, ttl] of this.justPressedBuffers.entries()) {
      const next = ttl - dt;
      if (next <= 0) {
        this.justPressedBuffers.delete(action);
      } else {
        this.justPressedBuffers.set(action, next);
      }
    }
  }

  public getMoveAxis(): Vector2 {
    if (this.touchActive && (Math.abs(this.touchMoveVector.x) > 0.05 || Math.abs(this.touchMoveVector.y) > 0.05)) {
      return { x: this.touchMoveVector.x, y: this.touchMoveVector.y };
    }

    let x = 0;
    let y = 0;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) x -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) x += 1;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) y -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) y += 1;

    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.SQRT2;
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  public screenToWorld(cameraX: number, cameraY: number): Vector2 {
    const localX = this.mouseScreen.x - this.canvasRect.left;
    const localY = this.mouseScreen.y - this.canvasRect.top;
    return {
      x: cameraX + (localX - this.canvasRect.width * 0.5),
      y: cameraY + (localY - this.canvasRect.height * 0.5),
    };
  }
}
