import { useState, type ReactNode } from "react";

export interface DisclosureProps {
  readonly label: string;
  readonly isOpenAtFirst?: boolean;
  readonly children: ReactNode;
}

/** A line that opens what most people never need. Its content isn't rendered
 * while closed, so a closed model list asks the provider for nothing. */
export function Disclosure({ label, isOpenAtFirst = false, children }: DisclosureProps): JSX.Element {
  const [isOpen, setIsOpen] = useState(isOpenAtFirst);
  return (
    <div className="md-disclosure">
      <button
        type="button"
        className="md-disclosure-btn"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>{label}</span>
        <span className="md-chevron" aria-hidden="true" />
      </button>
      {isOpen && <div className="md-disclosure-body">{children}</div>}
    </div>
  );
}
