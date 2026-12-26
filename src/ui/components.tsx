import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import { goBack, href } from '../router';
import { Icon } from './icons';
import type { IconName } from './icons';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'plain';

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'icon' | 'type'> {
  variant?: ButtonVariant;
  icon?: IconName;
  block?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
}

export function Button({ variant = 'secondary', icon, block, children, class: cls, type = 'button', ...rest }: ButtonProps) {
  const classes = ['btn', `btn-${variant}`, block ? 'btn-block' : '', (cls as string) ?? ''].filter(Boolean).join(' ');
  return (
    <button type={type} class={classes} {...rest}>
      {icon && <Icon name={icon} size={20} />}
      {children && <span>{children}</span>}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'icon' | 'type'> {
  icon: IconName;
  label: string;
  disabled?: boolean;
}

export function IconButton({ icon, label, class: cls, ...rest }: IconButtonProps) {
  return (
    <button type="button" class={`icon-btn ${(cls as string) ?? ''}`} aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Kleine Zeile über dem Titel, z. B. die Begrüßung. */
  kicker?: string;
  /** Zurück-Knopf zeigen: führt zur Seite davor; dieser Pfad gilt nur, wenn es keine gibt. */
  back?: string;
  actions?: ComponentChildren;
}

export function PageHeader({ title, subtitle, kicker, back, actions }: PageHeaderProps) {
  return (
    <header class="page-header">
      {back && (
        <button type="button" class="back-link" onClick={() => goBack(back)}>
          <Icon name="chevronLeft" size={22} />
          <span>Zurück</span>
        </button>
      )}
      <div class="page-header-row">
        <div>
          {kicker && <p class="page-kicker">{kicker}</p>}
          <h1>{title}</h1>
          {subtitle && <p class="page-subtitle">{subtitle}</p>}
        </div>
        {actions && <div class="page-actions">{actions}</div>}
      </div>
    </header>
  );
}

export function Section({ title, children, footer }: { title?: string; children: ComponentChildren; footer?: ComponentChildren }) {
  return (
    <section class="section">
      {title && <h2 class="section-title">{title}</h2>}
      {children}
      {footer && <p class="section-footer">{footer}</p>}
    </section>
  );
}

export function Card({ children, class: cls }: { children: ComponentChildren; class?: string }) {
  return <div class={cls ? `card ${cls}` : 'card'}>{children}</div>;
}

type BannerTone = 'info' | 'warn' | 'danger';

export function Banner({
  tone = 'info',
  icon,
  title,
  children,
  action,
}: {
  tone?: BannerTone;
  icon?: IconName;
  title: string;
  children?: ComponentChildren;
  action?: ComponentChildren;
}) {
  return (
    <div class={`banner banner-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon name={icon ?? (tone === 'info' ? 'info' : 'alert')} />
      <div class="banner-body">
        <strong>{title}</strong>
        {children && <div class="banner-text">{children}</div>}
        {action && <div class="banner-action">{action}</div>}
      </div>
    </div>
  );
}

/** Zeile einer Liste, die zu einer Unterseite führt. */
export function LinkRow({ path, icon, label, detail }: { path: string; icon: IconName; label: string; detail?: string }) {
  return (
    <a class="link-row" href={href(path)}>
      <span class="link-row-icon">
        <Icon name={icon} size={22} />
      </span>
      <span class="link-row-label">{label}</span>
      {detail && <span class="link-row-detail">{detail}</span>}
      <Icon name="chevronRight" size={20} class="link-row-chevron" />
    </a>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; icon?: IconName }>;
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div class="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={o.value === value}
          class={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
          key={o.value}
        >
          {o.icon && <Icon name={o.icon} size={18} />}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ColorDot({ color }: { color: string }) {
  return <span class="color-dot" style={{ background: color }} aria-hidden="true" />;
}

export function Loading() {
  return (
    <div class="loading" role="status" aria-live="polite">
      Lädt …
    </div>
  );
}
