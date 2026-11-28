import React from "react";
import { Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Quiz from "./pages/Quiz";
import Result from "./pages/Result";
import MyResults from "./pages/MyResults";
import Analysis from "./pages/Analysis";
import Leaderboard from "./pages/leaderboard";
import Register from "./pages/Register";

const App = () => {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/quiz" element={<Quiz />} />
      <Route path="/result" element={<Result />} />
      <Route path="/my-results" element={<MyResults />} />
      <Route path="/analysis" element={<Analysis />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/register" element={<Register />} />
    </Routes>
  );
};

export default App;