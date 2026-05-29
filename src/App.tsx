import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Home from "@/pages/Home";
import Train from "@/pages/Train";
import Render from "@/pages/Render";
import Gallery from "@/pages/Gallery";

export default function App() {
  return (
    <Router>
      <div className="min-h-screen bg-space-950">
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/train" element={<Train />} />
          <Route path="/render/:modelId" element={<Render />} />
          <Route path="/gallery" element={<Gallery />} />
        </Routes>
      </div>
    </Router>
  );
}
