/** Text from a machine, as it is. */
export function TextBlock({ label, text }: { label: string; text: string }) {
  return (
    <pre
      aria-label={label}
      className="mt-1.5 max-h-96 overflow-auto overscroll-contain rounded-2xl bg-terminal p-4 font-mono text-[13px] leading-relaxed wrap-anywhere whitespace-pre-wrap select-text"
    >
      {text}
    </pre>
  )
}
