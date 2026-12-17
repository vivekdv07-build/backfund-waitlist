import { useEffect, useRef, useState } from 'react';

export default function MultiSelectDropdown({
  id,
  labelId,
  name,
  options,
  selected,
  disabled,
  onToggle,
  otherInput
}) {
  const [open, setOpen] = useState(false);
  const detailsRef = useRef(null);
  const summaryRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (open && detailsRef.current && !detailsRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEscape(e) {
      if (open && e.key === 'Escape') {
        setOpen(false);
        summaryRef.current?.focus();
      }
    }
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  let summaryText = 'Choose any that apply';
  if (selected.length > 2) {
    summaryText = `${selected.slice(0, 2).join(', ')} +${selected.length - 2}`;
  } else if (selected.length > 0) {
    summaryText = selected.join(', ');
  }

  return (
    <>
      <details
        ref={detailsRef}
        className="multi"
        id={id}
        open={open}
        onToggle={(e) => setOpen(e.currentTarget.open)}
      >
        <summary ref={summaryRef} aria-labelledby={labelId}>
          <span className={selected.length === 0 ? 'mv ph' : 'mv'}>{summaryText}</span>
        </summary>
        <div className="mp">
          {options.map((opt) => (
            <label className="mo" key={opt}>
              <input
                type="checkbox"
                name={name}
                value={opt}
                disabled={disabled}
                checked={selected.includes(opt)}
                onChange={() => onToggle(opt)}
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      </details>
      {otherInput}
    </>
  );
}
