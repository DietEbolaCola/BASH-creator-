import { HouseProvider } from "./ui/houseContext";
import { Router } from "./ui/router";
import { ThemeProvider } from "./ui/theme";

export default function Creator() {
  return (
    <ThemeProvider>
      <HouseProvider>
        <div className="app-frame">
          <Router />
        </div>
      </HouseProvider>
    </ThemeProvider>
  );
}
