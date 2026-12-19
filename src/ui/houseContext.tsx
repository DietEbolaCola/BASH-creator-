import { createContext, useContext, useState, type ReactNode } from "react";
import { loadHouse, saveHouse, type HouseRules } from "../engine/house";

const HouseContext = createContext<{ house: HouseRules; setHouse: (house: HouseRules) => void } | null>(null);

export function HouseProvider({ children }: { children: ReactNode }) {
  const [house, setHouseState] = useState<HouseRules>(() => loadHouse());
  const setHouse = (next: HouseRules) => {
    saveHouse(next);
    setHouseState(next);
  };
  return <HouseContext.Provider value={{ house, setHouse }}>{children}</HouseContext.Provider>;
}

export function useHouse() {
  const value = useContext(HouseContext);
  if (!value) throw new Error("House rules are not available.");
  return value;
}
