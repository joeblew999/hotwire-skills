import { Application } from "@hotwired/stimulus";
import type { ControllerConstructor } from "@hotwired/stimulus";

const application = Application.start();

// controllers/reset_form_controller.ts registers as "reset-form", controllers/bridge/button_controller.ts
// as "bridge--button": a controller is added by adding its file.
const modules = import.meta.glob<{ default: ControllerConstructor }>("./**/*_controller.ts", {
  eager: true,
});
for (const [path, module] of Object.entries(modules)) {
  const name = path
    .replace(/^\.\//, "")
    .replace(/_controller\.ts$/, "")
    .replaceAll("/", "--")
    .replaceAll("_", "-");
  application.register(name, module.default);
}
