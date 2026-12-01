import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search } from 'lucide-react';

export interface Select2Option {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  colorHex?: string;
  icon?: React.ReactNode;
}

interface Select2Props {
  value: string;
  onChange: (value: string) => void;
  options: Select2Option[];
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}

interface DropdownCoords {
  top: number;
  left: number;
  width: number;
}

/**
 * Custom Select2-style rich dropdown rendered in a document.body Portal
 * with z-[99999] so it NEVER clips or hides behind sibling bento cards.
 */
export const Select2: React.FC<Select2Props> = ({
  value,
  onChange,
  options,
  placeholder = 'Select an option...',
  searchPlaceholder = 'Type to filter options...',
  searchable = true,
  className = '',
  size = 'md',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [coords, setCoords] = useState<DropdownCoords>({ top: 0, left: 0, width: 260 });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setCoords({
      top: rect.bottom + 8,
      left: rect.left,
      width: Math.max(rect.width, 240),
    });
  };

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 30);
    }
  }, [isOpen]);

  const filteredOptions = options.filter((opt) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      opt.label.toLowerCase().includes(q) ||
      (opt.description?.toLowerCase().includes(q) ?? false) ||
      (opt.badge?.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className={`relative select-none ${className}`}>
      {/* Trigger Pill / Box */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2.5 rounded-2xl bg-white border transition-all cursor-pointer text-left ${
          size === 'sm' ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-sm'
        } ${
          isOpen
            ? 'border-[#141414] ring-3 ring-[#E06348]/20 shadow-md'
            : 'border-[#E6E4DF] hover:border-[#141414]/40 shadow-2xs'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {selectedOption?.colorHex && (
            <span
              className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0 shadow-2xs"
              style={{ backgroundColor: selectedOption.colorHex }}
            />
          )}
          {selectedOption?.icon && (
            <span className="text-[#E06348] shrink-0">{selectedOption.icon}</span>
          )}
          <div className="truncate">
            <span className="font-bold text-[#141414] block truncate">
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            {selectedOption?.description && size === 'md' && (
              <span className="text-[11px] text-[#7A7A7A] block truncate">
                {selectedOption.description}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {selectedOption?.badge && (
            <span className="px-2 py-0.5 rounded-full bg-[#E06348]/12 text-[#E06348] text-[10px] font-extrabold">
              {selectedOption.badge}
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-[#7A7A7A] transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#E06348]' : ''
            }`}
          />
        </div>
      </button>

      {/* Portal Popover Menu rendered at document.body with z-[99999] */}
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              zIndex: 99999,
            }}
            className="rounded-[22px] bg-white border border-[#E6E4DF] shadow-[0_24px_60px_rgba(20,20,20,0.22)] overflow-hidden animate-scale-pop origin-top"
          >
            {/* Select2 Search Input Bar */}
            {searchable && (
              <div className="p-2.5 border-b border-[#F0EEE9] bg-[#FAF9F6]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8E8E8E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-[#E6E4DF] text-xs font-semibold text-[#141414] placeholder:text-[#A3A29E] focus:outline-none focus:border-[#E06348]"
                  />
                </div>
              </div>
            )}

            {/* Options List */}
            <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
              {filteredOptions.length === 0 ? (
                <div className="py-4 px-3 text-center text-xs text-[#8E8E8E]">
                  No matching options found
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#141414] text-white shadow-xs'
                          : 'text-[#141414] hover:bg-[#F4F3EF]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {opt.colorHex && (
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: opt.colorHex }}
                          />
                        )}
                        {opt.icon && (
                          <span
                            className={`shrink-0 ${
                              isSelected ? 'text-[#E06348]' : 'text-[#5C5C5C]'
                            }`}
                          >
                            {opt.icon}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">
                            {opt.label}
                          </div>
                          {opt.description && (
                            <div
                              className={`text-[10px] truncate ${
                                isSelected ? 'text-white/75' : 'text-[#7A7A7A]'
                              }`}
                            >
                              {opt.description}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {opt.badge && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                              isSelected
                                ? 'bg-[#E06348] text-white'
                                : 'bg-[#E06348]/12 text-[#E06348]'
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#E06348]" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
