import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./style.css";
import { startFeedback } from "./feedback.ts";

startFeedback();

createRoot(document.getElementById("root")!).render(<App />);
