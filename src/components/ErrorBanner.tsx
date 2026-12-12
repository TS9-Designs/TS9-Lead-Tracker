export function ErrorBanner({ message, onDismiss, className = '' }: { message: string; onDismiss: () => void; className?: string }) {
  return (
    <p role="alert" className={`flex items-center justify-between gap-3 rounded-card border border-danger px-4 py-2 text-danger ${className}`}>
      {message}
      <button className="cursor-pointer" onClick={onDismiss}>Dismiss</button>
    </p>
  )
}
