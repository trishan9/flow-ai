// Global test setup, loaded by Vitest before each test file.
// - Adds jest-dom matchers (toBeInTheDocument, toHaveClass, …) to `expect`.
// - Unmounts React trees after every test so they don't leak between cases.
import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => cleanup())
