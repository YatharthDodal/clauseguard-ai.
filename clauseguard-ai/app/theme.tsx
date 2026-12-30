"use client";
import { Sun, Moon } from "lucide-react";
import { useState, useEffect } from "react";
export default function Theme() {
  const [dark, set] = useState(false);
  function apply(value: boolean) {
    document.documentElement.classList.toggle("dark", value);
    set(value);
  }
  useEffect(() => apply(localStorage.getItem("theme") === "dark"), []);
  return (
    <button
      className="theme"
      aria-label={dark ? "Use light mode" : "Use dark mode"}
      onClick={() => {
        localStorage.setItem("theme", dark ? "light" : "dark");
        apply(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
