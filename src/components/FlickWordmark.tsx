import React from 'react';

interface FlickWordmarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  onDark?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<FlickWordmarkProps['size']>, string> = {
  xs: 'text-xl',
  sm: 'text-2xl',
  md: 'text-3xl',
  lg: 'text-4xl',
};

export const FlickWordmark: React.FC<FlickWordmarkProps> = ({
  size = 'md',
  onDark = false,
  className = '',
}) => {
  const colorClasses = onDark
    ? 'text-sky-400 drop-shadow-[0_0_16px_rgba(59,130,246,0.55)]'
    : 'text-sky-500 dark:text-sky-400 orange:text-sky-600 drop-shadow-[0_0_12px_rgba(59,130,246,0.38)]';

  return (
    <span
      className={`font-splash inline-block select-none font-bold tracking-normal leading-none whitespace-nowrap ${SIZE_CLASSES[size]} ${colorClasses} ${className}`}
    >
      Flick
    </span>
  );
};
