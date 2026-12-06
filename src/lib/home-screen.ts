export type HomeScreen = "board" | "calendar"

export const HOME_SCREEN_APPLIED_KEY = "home-screen-applied"

export function parseHomeScreen(value: unknown): HomeScreen {
  return value === "calendar" ? "calendar" : "board"
}

export function shouldRedirectToCalendar(input: {
  homeScreen: HomeScreen
  applied: boolean
  explicitBoard: boolean
}): boolean {
  return input.homeScreen === "calendar" && !input.applied && !input.explicitBoard
}
