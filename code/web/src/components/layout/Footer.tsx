export function Footer() {
  return (
    <footer className="mx-auto mt-10 w-full max-w-[1380px] border-t border-dashed border-neutral-300 px-4 pb-24 pt-6 text-center text-[12px] text-neutral-500 dark:border-neutral-700 lg:pb-8">
      <p>
        Made with <span aria-hidden="true">💖</span> and way too much chai by{" "}
        <b className="text-[#ed111c]">Pratham, Bhavya, Ananya &amp; Hitesh</b>
      </p>
      <p className="mt-1">
        2026 · UCS503 Engineering Project · No bugs were harmed*{" "}
        <span aria-hidden="true">🐛</span>
      </p>
      <p className="mt-1 text-[10px] opacity-70">
        *okay, a few were. sorry, little guys.
      </p>
    </footer>
  );
}