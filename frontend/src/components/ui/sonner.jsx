import { Toaster as HotToaster } from "react-hot-toast";
import { useTheme } from "../../context/ThemeContext";

const Toaster = () => {
  const { theme = "light" } = useTheme();

  return (
    <HotToaster
      position="top-right"
      toastOptions={{
        duration: 3000,
        style: {
          borderRadius: "11px",
          background: theme === "dark" ? "#262626" : "#fff",
          color: theme === "dark" ? "#e5e5e5" : "#1e293b",
          fontSize: "0.875rem",
          boxShadow: theme === "dark"
            ? "0 4px 12px rgba(0,0,0,0.4)"
            : "0 4px 12px rgba(0,0,0,0.08)",
          border: theme === "dark" ? "1px solid #404040" : "1px solid #e2e8f0",
        },
        success: {
          iconTheme: {
            primary: "#10b981",
            secondary: theme === "dark" ? "#262626" : "#fff",
          },
        },
        error: {
          iconTheme: {
            primary: "#f43f5e",
            secondary: theme === "dark" ? "#262626" : "#fff",
          },
        },
      }}
    />
  );
};

export { Toaster };
