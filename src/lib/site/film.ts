export function shouldPlayFilm(input: { tabHidden: boolean; heroOnScreen: boolean }): boolean {
  return !input.tabHidden && input.heroOnScreen;
}
