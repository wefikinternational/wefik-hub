import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  // Add any custom props here if needed later
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => {
    // Determine base styling. Checkboxes and radios have different default aesthetics.
    const isCheckOrRadio = type === 'checkbox' || type === 'radio';
    const isFile = type === 'file';

    const baseClasses = isCheckOrRadio || isFile
      ? className || ''
      : 'w-full px-3 py-2.5 bg-surface border border-line-strong rounded-md text-sm text-fg shadow-xs hover:border-fg-subtle/60 focus:outline-none focus:border-brand-500 focus:ring-[3px] focus:ring-brand-500/15 transition-[border-color,box-shadow] placeholder:text-fg-subtle disabled:opacity-60 disabled:cursor-not-allowed';

    return (
      <input
        type={type}
        className={`${baseClasses} ${!isCheckOrRadio && !isFile && className ? className : ''}`.trim()}
        ref={ref}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';

export default Input;
