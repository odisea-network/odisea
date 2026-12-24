import { Component, Directive, ElementRef, ViewEncapsulation, booleanAttribute, input, signal, viewChild } from '@angular/core';
import { ButtonDirective } from '../button/button.directive';
import { Icon } from '../icon/icon';

let nextId = 0;

/** One entry of a `ui-menu`: `<button uiMenuItem (click)="…">Анулирай плащането</button>`. */
@Directive({
  selector: 'button[uiMenuItem]',
  host: {
    class: 'ui-menu__item',
    role: 'menuitem',
    tabindex: '-1',
    type: 'button',
    '[class.ui-menu__item--danger]': 'danger()',
  },
})
export class MenuItem {
  readonly danger = input(false, { transform: booleanAttribute });
}

/**
 * A row's secondary actions behind a "⋯" button, so rare or corrective actions do not shout on
 * every row. Opens below its button, arrow keys move between items, Escape or a click outside
 * closes it and focus goes back to the button.
 */
@Component({
  selector: 'ui-menu',
  imports: [ButtonDirective, Icon],
  encapsulation: ViewEncapsulation.None,
  template: `
    <button
      #opener
      type="button"
      uiButton="ghost"
      size="sm"
      iconOnly
      aria-haspopup="menu"
      [attr.popovertarget]="id"
      [attr.aria-label]="label()"
      [attr.aria-expanded]="open()"
    >
      <ui-icon name="more" />
    </button>
    <div
      #pop
      popover="auto"
      role="menu"
      class="ui-menu"
      [id]="id"
      [attr.aria-label]="label()"
      (toggle)="onToggle($event)"
      (keydown)="onKey($event)"
      (click)="onClick($event)"
    >
      <ng-content />
    </div>
  `,
  styleUrl: './menu.scss',
  host: { class: 'ui-menu-host' },
})
export class Menu {
  /** What the menu is for: "Действия за плащане от 12.09.2026". */
  readonly label = input.required<string>();

  protected readonly id = `ui-menu-${++nextId}`;
  protected readonly open = signal(false);

  private readonly opener = viewChild.required<ElementRef<HTMLButtonElement>>('opener');
  private readonly pop = viewChild.required<ElementRef<HTMLElement>>('pop');

  protected onToggle(event: Event): void {
    const opened = (event as ToggleEvent).newState === 'open';
    this.open.set(opened);
    if (!opened) return;
    this.position();
    this.items()[0]?.focus();
  }

  protected onKey(event: KeyboardEvent): void {
    const items = this.items();
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const move = (to: number) => {
      event.preventDefault();
      items[(to + items.length) % items.length]?.focus();
    };
    switch (event.key) {
      case 'ArrowDown': return move(at + 1);
      case 'ArrowUp': return move(at - 1);
      case 'Home': return move(0);
      case 'End': return move(items.length - 1);
      case 'Tab': return this.close();
    }
  }

  protected onClick(event: Event): void {
    if ((event.target as HTMLElement).closest('.ui-menu__item:not(:disabled)')) this.close();
  }

  private close(): void {
    const pop = this.pop().nativeElement;
    if (pop.matches(':popover-open')) pop.hidePopover();
    this.opener().nativeElement.focus();
  }

  private items(): HTMLButtonElement[] {
    return Array.from(this.pop().nativeElement.querySelectorAll<HTMLButtonElement>('.ui-menu__item:not(:disabled)'));
  }

  /** Below the button, right edges aligned; above it when there is no room below. */
  private position(): void {
    const anchor = this.opener().nativeElement.getBoundingClientRect();
    const pop = this.pop().nativeElement;
    const margin = 8;
    let top = anchor.bottom + 4;
    if (top + pop.offsetHeight > window.innerHeight - margin) top = Math.max(margin, anchor.top - 4 - pop.offsetHeight);
    const left = Math.max(margin, Math.min(anchor.right - pop.offsetWidth, window.innerWidth - pop.offsetWidth - margin));
    pop.style.top = `${top}px`;
    pop.style.left = `${left}px`;
  }
}
