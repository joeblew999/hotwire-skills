import { Application } from "@hotwired/stimulus";
import {
  AlertBridgeController,
  ButtonBridgeController,
  FormBridgeController,
  HapticBridgeController,
  MenuBridgeController,
  ReviewPromptBridgeController,
  SearchBridgeController,
  ShareBridgeController,
} from "@joemasilotti/bridge-components";
import { registerControllers } from "stimulus-vite-helpers";

const application = Application.start();

// controllers/reset_form_controller.ts registers as "reset-form", controllers/bridge/passkey_controller.ts as
// "bridge--passkey": a controller is added by adding its file. In development, a saved controller replaces the
// running one without reloading the page (vite-plugin-stimulus-hmr, vite.config.ts).
registerControllers(application, import.meta.glob("./**/*_controller.ts", { eager: true }));

// The web halves of joemasilotti/bridge-components, whose Swift and Kotlin halves the phone apps register
// (Bridgework.coreComponents). Each loads only in an app that has its native half: in a browser, the HTML it stands
// for works as it is. Its "toast" is used through controllers/bridge/notice_controller.ts, and its "theme" has a web
// half of this app's own, controllers/bridge/theme_controller.ts.
application.register("bridge--alert", AlertBridgeController);
application.register("bridge--button", ButtonBridgeController);
application.register("bridge--form", FormBridgeController);
application.register("bridge--haptic", HapticBridgeController);
application.register("bridge--menu", MenuBridgeController);
application.register("bridge--review-prompt", ReviewPromptBridgeController);
application.register("bridge--search", SearchBridgeController);
application.register("bridge--share", ShareBridgeController);
