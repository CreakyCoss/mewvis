export declare const withFileLock: <T>(
  path: string,
  run: () => Promise<T>,
) => Promise<T>;
export declare const writeFileAtomic: (
  path: string,
  text: string,
  options?: { mode?: number; dirMode?: number },
) => Promise<void>;
