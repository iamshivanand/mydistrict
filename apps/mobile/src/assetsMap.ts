import type { ImageSourcePropType } from "react-native";
import type { ServiceImageKey } from "@mydistrict/shared-types";

export const SERVICE_IMAGES: Record<ServiceImageKey, ImageSourcePropType> = {
  "ac-service": require("../assets/services/ac-service.jpg"),
  "plumbing-fix": require("../assets/services/plumbing-fix.jpg"),
  "electrician-work": require("../assets/services/electrician-work.jpg"),
  "home-cleaning": require("../assets/services/home-cleaning.jpg"),
  "salon-home": require("../assets/services/salon-home.jpg"),
  "ro-purifier": require("../assets/services/ro-purifier.jpg"),
};
