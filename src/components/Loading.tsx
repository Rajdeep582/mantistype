export function Loading({ children, overlay = false }: { children: string; overlay?: boolean }) {
  return (
    <div className={overlay ? "loading loading-overlay" : "loading"} role="status">
      {children}
    </div>
  );
}
