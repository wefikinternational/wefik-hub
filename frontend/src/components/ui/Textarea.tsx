import React, { forwardRef } from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  // Add any custom props here if needed later
}

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    const baseClasses = 'w-full px-3 py-2.5 bg-surface border border-line-strong rounded-md text-sm text-fg shadow-xs hover:border-fg-subtle/60 focus:outline-none focus:border-brand-500 focus:ring-[3px] focus:ring-brand-500/15 transition-[border-color,box-shadow] placeholder:text-fg-subtle disabled:opacity-60 disabled:cursor-not-allowed resize-none';

    return (
      <textarea
        className={`${baseClasses} ${className || ''}`.trim()}
        ref={ref}
        {...props}
      />
    );
  }
);

Textarea.displayName = 'Textarea';

export default Textarea;
