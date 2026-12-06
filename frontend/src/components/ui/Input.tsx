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
      : 'w-full px-3 py-2.5 bg-white border border-gray-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 transition-all placeholder-gray-400 text-gray-900';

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
