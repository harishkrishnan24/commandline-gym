/** Buttons and form controls. Behaviour comes from UI SDK, looks from kit.css. */
import type { ComponentProps, MouseEvent, ReactElement, ReactNode } from 'react'
import { Button as UiButton } from '@ui-sdk/react/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { Progress as UiProgress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from '@ui-sdk/react/progress'
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from '@ui-sdk/react/segmented-control'
import { Switch as UiSwitch, SwitchThumb } from '@ui-sdk/react/switch'
import { Tooltip as UiTooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip'
import './kit.css'

type Native = Omit<ComponentProps<'button'>, 'onClick' | 'children' | 'className'> & { className?: string }
export interface ButtonProps extends Native {
  variant?: 'primary' | 'quiet' | 'hot'
  size?: 'sm' | 'md' | 'lg'
  /** Shows a spinner and ignores presses. Returning a promise from onClick does the same on its own. */
  loading?: boolean
  onClick?: (e: MouseEvent<HTMLElement>) => unknown
  children: ReactNode
}
export function Button({ variant = 'primary', size = 'md', loading, disabled, className = '', children, ...rest }: ButtonProps) {
  return (
    <UiButton {...rest} disabled={disabled || loading} focusableWhenDisabled={loading} aria-busy={loading || undefined} data-loading={loading ? '' : undefined}
      className={`k-btn k-btn-${variant} k-btn-${size} ${className}`}>
      <span className="k-btn-label">{children}</span>
      <span className="k-spin" aria-hidden="true" />
    </UiButton>
  )
}

export type Side = 'top' | 'right' | 'bottom' | 'left'
/** A short hint on hover and keyboard focus. The child must be a single element that accepts a ref. */
export function Tooltip({ text, side = 'top', children }: { text: ReactNode; side?: Side; children: ReactElement }) {
  return (
    <UiTooltip delay={350}>
      <TooltipTrigger render={children} />
      <TooltipContent className="k-tip" side={side} sideOffset={8} collisionPadding={8}>{text}</TooltipContent>
    </UiTooltip>
  )
}

export interface IconButtonProps extends Native { /** Names the button and fills its tooltip. */ label: string; side?: Side; children: ReactNode; onClick?: (e: MouseEvent<HTMLElement>) => unknown }
export function IconButton({ label, side, className = '', children, ...rest }: IconButtonProps) {
  return (
    <Tooltip text={label} side={side}>
      <UiButton {...rest} aria-label={label} className={`k-icon-btn ${className}`}>{children}</UiButton>
    </Tooltip>
  )
}

export interface SegmentedProps<T extends string> { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; disabled?: boolean }[]; className?: string }
export function Segmented<T extends string>({ label, value, onChange, options, className = '' }: SegmentedProps<T>) {
  return (
    <SegmentedControl aria-label={label} value={value} onValueChange={v => v && onChange(v as T)} className={`k-seg ${className}`}>
      <SegmentedControlIndicator className="k-seg-ind" />
      {options.map(o => <SegmentedControlItem key={o.value} value={o.value} disabled={o.disabled} className="k-seg-item">{o.label}</SegmentedControlItem>)}
    </SegmentedControl>
  )
}

export function Switch({ label, hint, checked, onChange, disabled }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="k-switch-row">
      <span className="k-switch-text"><span>{label}</span>{hint && <small>{hint}</small>}</span>
      <UiSwitch checked={checked} onCheckedChange={v => onChange(v)} disabled={disabled} className="k-switch"><SwitchThumb className="k-switch-thumb" /></UiSwitch>
    </label>
  )
}

export interface TextFieldProps extends Omit<ComponentProps<'input'>, 'onChange' | 'value' | 'defaultValue' | 'className'> {
  label: ReactNode; value: string; onChange: (v: string) => void; hint?: ReactNode
  /** Shown under the field, and marks it invalid. */
  error?: ReactNode
}
export function TextField({ label, value, onChange, hint, error, ...rest }: TextFieldProps) {
  return (
    <Field invalid={!!error} className="k-field">
      <FieldLabel className="k-label">{label}</FieldLabel>
      <Input {...rest} value={value} onValueChange={v => onChange(v)} className="k-input" />
      {error ? <FieldError match className="k-error">{error}</FieldError> : hint ? <FieldDescription className="k-hint">{hint}</FieldDescription> : null}
    </Field>
  )
}

export interface ProgressProps { /** 0 to `max`; null while unknown. */ value: number | null; max?: number; label: string; /** Hide the label and number, keeping them for screen readers. */ bare?: boolean; /** "3 of 8" instead of a percentage. */ text?: string }
export function Progress({ value, max = 1, label, bare, text }: ProgressProps) {
  return (
    <UiProgress value={value} max={max} className="k-prog" aria-label={bare ? label : undefined} getValueLabel={text ? () => text : undefined} format={{ style: 'percent' }}>
      {!bare && <span className="k-prog-head"><ProgressLabel>{label}</ProgressLabel>{text ? <span aria-hidden="true">{text}</span> : <ProgressValue />}</span>}
      <ProgressTrack className="k-prog-track"><ProgressIndicator className="k-prog-bar" /></ProgressTrack>
    </UiProgress>
  )
}
