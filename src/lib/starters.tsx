// Suggested questions over the loaded Bristol sample. Each one should
// produce a different screen, composed by the model from lookout tool data.
export const STARTERS = [
  {
    displayText: "Audit this dataset",
    prompt: "Audit the loaded Bristol dataset. Give me the verdict screen.",
  },
  {
    displayText: "Show the worst evidence",
    prompt: "Show me the worst out-of-bounds evidence, with measurements.",
  },
  {
    displayText: "How empty is it?",
    prompt: "How many images are empty, and should I keep them?",
  },
  {
    displayText: "Give me the repair plan",
    prompt: "What would you fix first? Show the repair plan.",
  },
];
