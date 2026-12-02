import { Application } from "@hotwired/stimulus";
import { registerControllers } from "stimulus-vite-helpers";

const application = Application.start();

// controllers/reset_form_controller.ts registers as "reset-form", controllers/bridge/button_controller.ts as
// "bridge--button": a controller is added by adding its file. In development, a saved controller replaces the
// running one without reloading the page (vite-plugin-stimulus-hmr, vite.config.ts).
registerControllers(application, import.meta.glob("./**/*_controller.ts", { eager: true }));
