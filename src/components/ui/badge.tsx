import * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({
  className,
  variant = 'secondary',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'secondary' | 'outline' | 'destructive';
}) {
  const styles =
    variant === 'default'
      ? 'bg-primary text-primary-foreground'
      : variant === 'destructive'
        ? 'bg-destructive text-destructive-foreground'
        : variant === 'outline'
          ? 'border border-border text-foreground'
          : 'bg-secondary text-secondary-foreground';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium',
        styles,
        className,
      )}
      {...props}
    />
  );
}
