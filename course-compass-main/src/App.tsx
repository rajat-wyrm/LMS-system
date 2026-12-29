import { ThemeProvider } from "@/context/ThemeContext";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { AppRouter } from "./routes/AppRouter";

function App() {
  return (
    <ThemeProvider>
      <AppRouter />
      <Toaster />
      <Sonner />
    </ThemeProvider>
  );
}

export default App;
