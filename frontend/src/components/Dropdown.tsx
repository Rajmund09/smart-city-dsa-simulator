import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface DropdownOption {
  value: string;
  label: string;
  hint?: string;
}

export interface DropdownGroup {
  label: string;
  options: DropdownOption[];
}

interface DropdownProps {
  value: string;
  onChange: (value: string) => void;
  options?: DropdownOption[];
  groups?: DropdownGroup[];
  placeholder?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  variant?: 'pill' | 'field';
  className?: string;
  ariaLabel?: string;
}

export const Dropdown: React.FC<DropdownProps> = ({
  value,
  onChange,
  options = [],
  groups,
  placeholder = 'Select...',
  icon,
  disabled = false,
  variant = 'field',
  className = '',
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxHeight: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, minWidth: 180, maxHeight: 280, openUpward: false });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const allOptions = groups ? groups.flatMap((g) => g.options) : options;
  const selected = allOptions.find((o) => o.value === value);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const spaceAbove = rect.top - 16;
    const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(300, openUpward ? spaceAbove : spaceBelow));
    const minWidth = Math.max(rect.width, 190);
    let left = rect.left;
    if (left + minWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - minWidth - 12);
    }

    setMenuStyle({
      top: openUpward ? rect.top - 8 : rect.bottom + 8,
      left,
      minWidth,
      maxHeight,
      openUpward,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const handleSelect = (optValue: string) => {
    onChange(optValue);
    setOpen(false);
  };

  const renderOption = (opt: DropdownOption) => {
    const isSelected = opt.value === value;
    return (
      <button
        key={opt.value}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => handleSelect(opt.value)}
        className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
          isSelected
            ? 'bg-[#E7F3EF] text-[#2B5447] font-semibold dark:bg-[#4E8A78]/25 dark:text-[#A8D5C7]'
            : 'text-stone-700 dark:text-stone-200 hover:bg-[#F3EEE5] dark:hover:bg-white/6 font-medium'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate">{opt.label}</div>
          {opt.hint && (
            <div className="text-[10px] text-stone-400 dark:text-stone-500 truncate mt-0.5 font-mono">
              {opt.hint}
            </div>
          )}
        </div>
        {isSelected && (
          <Check className="w-3.5 h-3.5 text-[#4E8A78] dark:text-[#8DC4B3] shrink-0" />
        )}
      </button>
    );
  };

  const triggerClasses =
    variant === 'pill'
      ? `inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer shadow-sm border ${
          open
            ? 'bg-[#FFFDF9] dark:bg-[#221F1B] border-[#4E8A78] ring-2 ring-[#4E8A78]/20 text-stone-900 dark:text-[#FAF7F2]'
            : 'bg-[#FFFDF9] dark:bg-[#1C1A17] border-stone-200/90 dark:border-stone-700/80 text-stone-800 dark:text-stone-100 hover:border-[#4E8A78]/60'
        }`
      : `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
          disabled
            ? 'opacity-45 cursor-not-allowed bg-stone-200/40 dark:bg-white/5 border-transparent text-stone-400'
            : open
            ? 'bg-[#FFFDF9] dark:bg-[#1E2229] border-[#4E8A78] ring-2 ring-[#4E8A78]/20 text-stone-900 dark:text-[#FAF7F2]'
            : 'bg-[#F7F4EE]/85 dark:bg-[#1C2027] border-stone-300/70 dark:border-white/10 text-stone-800 dark:text-stone-100 hover:border-[#4E8A78]/55'
        }`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`${triggerClasses} ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {icon && <span className="shrink-0 flex items-center">{icon}</span>}
          <span
            className={`truncate ${
              selected ? '' : 'text-stone-400 dark:text-stone-500 font-medium'
            }`}
          >
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-stone-400 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#4E8A78] dark:text-[#8DC4B3]' : ''
          }`}
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menuRef}
              role="listbox"
              initial={{ opacity: 0, y: menuStyle.openUpward ? 6 : -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: menuStyle.openUpward ? 6 : -6, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              style={{
                position: 'fixed',
                left: menuStyle.left,
                minWidth: menuStyle.minWidth,
                maxHeight: menuStyle.maxHeight,
                ...(menuStyle.openUpward
                  ? { bottom: window.innerHeight - menuStyle.top }
                  : { top: menuStyle.top }),
              }}
              className="z-[9999] overflow-y-auto rounded-2xl p-1.5 bg-[#FFFDF9] dark:bg-[#1C1A17] border border-stone-200/90 dark:border-stone-700/80 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.38)] backdrop-blur-xl scrollbar-thin"
            >
              {groups ? (
                <div className="space-y-2">
                  {groups.map((group) => (
                    <div key={group.label}>
                      <div className="px-3 pt-2 pb-1 text-[9px] font-bold uppercase tracking-[0.18em] text-stone-400 dark:text-stone-500">
                        {group.label}
                      </div>
                      <div className="space-y-0.5">{group.options.map(renderOption)}</div>
                    </div>
                  ))}
                </div>
              ) : allOptions.length > 0 ? (
                <div className="space-y-0.5">{allOptions.map(renderOption)}</div>
              ) : (
                <div className="px-3 py-3 text-center text-[11px] text-stone-400">
                  No options available
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
};
