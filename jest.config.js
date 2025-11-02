module.exports = {
    // Use the browser-like environment for React/component tests
    testEnvironment: "jsdom",
  
    // Where test files live / how to detect tests
    testMatch: [
      "<rootDir>/__tests__/**/*.test.js",
      "<rootDir>/**/*.test.js",
    ],
  
    // File types Jest understands
    moduleFileExtensions: ["js", "jsx"],
  
    // We’re not transforming with Babel here yet — this is fine because
    // our tests and code are plain JS, not TS or modern JSX imports from next/*
    transform: {},
  
    // Run this setup file after env is ready (adds jest-dom, fetch, etc)
    setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
  
    // Ignore Next.js build output etc
    modulePathIgnorePatterns: ["<rootDir>/.next/", "<rootDir>/node_modules/"],
  };