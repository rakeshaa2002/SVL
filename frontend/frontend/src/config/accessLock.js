// Licence / credit lock, enforced entirely in the browser.
//
// While ACCESS_LOCKED is true every signed-in user (staff, customer, vendor) can still open the
// app and see their pages, but any menu item, button or form control they click is swallowed and
// the message below is shown instead. Only logging out still works.
//
// Flip to false and rebuild the frontend to hand the portal back.
export const ACCESS_LOCKED = false;

export const ACCESS_LOCKED_MESSAGE = "You have reached your credits. Please contact admin.";
