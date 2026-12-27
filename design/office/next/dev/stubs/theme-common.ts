export function PageMetadata(): null {
  return null;
}

export function useColorMode(): { colorMode: "light"; setColorMode: () => void } {
  return { colorMode: "light", setColorMode: () => undefined };
}
