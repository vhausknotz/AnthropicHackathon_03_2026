import { useEffect, useState } from "react";
import { HomePage } from "./components/home/HomePage";
import { AppShell } from "./components/layout/AppShell";
import { ThemeProvider } from "./components/theme/ThemeProvider";

function readIsProjectPage() {
  return /^\/projects\/[^/]+$/.test(window.location.pathname);
}

function App() {
  const [isProjectPage, setIsProjectPage] = useState(readIsProjectPage);

  useEffect(() => {
    const sync = () => setIsProjectPage(readIsProjectPage());
    window.addEventListener("popstate", sync);
    window.addEventListener("cursor:navigation", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("cursor:navigation", sync);
    };
  }, []);

  return (
    <ThemeProvider>
      <div className="h-dvh bg-background text-foreground">
        {isProjectPage ? <AppShell /> : <HomePage />}
      </div>
    </ThemeProvider>
  );
}

export default App;
