// The document has no layout until its first commit reaches the core (the first render runs while
// the bundle loads): element handles, computed styles and focus throw E_NO_LAYOUT until then.
export function laidOut() {
  try {
    void document.activeElement;
    return true;
  } catch (error) {
    if (error?.code === 'E_NO_LAYOUT') return false;
    throw error;
  }
}
