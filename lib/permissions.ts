// Every rule about who may see or do what. Pages, actions and queries ask here.
// Each rule is a small function that takes the viewer, or undefined for a visitor.

export const roles = ["member", "contributor", "admin"] as const;
export type Role = (typeof roles)[number];

/** The roles an invite can give. Only an existing account can be made an admin. */
export const invitedRoles = ["member", "contributor"] as const;
export type InvitedRole = (typeof invitedRoles)[number];

/** Whoever is signed in. A visitor has no viewer. `currentViewer` in lib/session.ts finds it. */
export type Viewer = {
  id: number;
  displayName: string;
  role: Role;
  /** Whether this session gave a code from the authenticator app, or a recovery code. */
  provedSecondStep: boolean;
};

/**
 * Whether someone may use the powers only an admin has. A password alone is never enough:
 * until the second step is set up, an admin can do no more than a visitor, and set it up.
 */
export function canAdminister(viewer: Viewer | undefined): boolean {
  return viewer?.role === "admin" && viewer.provedSecondStep;
}

/** An admin who gave only a password. */
export function mustSetUpSecondStep(viewer: Pick<Viewer, "role" | "provedSecondStep"> | undefined): boolean {
  return viewer?.role === "admin" && !viewer.provedSecondStep;
}

/** Only the admin has a second step. */
export function canOpenSecondStep(viewer: Viewer | undefined): boolean {
  return canAdminister(viewer) || mustSetUpSecondStep(viewer);
}

export type RecipeStatus = "draft" | "published";

/** The recipes someone may know about. Anything else is "not found" to them. */
export function visibleRecipeStatuses(viewer: Viewer | undefined): RecipeStatus[] {
  return viewer && !mustSetUpSecondStep(viewer) ? ["published", "draft"] : ["published"];
}

/**
 * Rating recipes and keeping favorites. Everyone may see the average, but whose rating is whose,
 * and what someone's favorites are, is shown to nobody else, the admin included.
 */
export function canRateAndKeepFavorites(viewer: Viewer | undefined): viewer is Viewer {
  return viewer !== undefined && !mustSetUpSecondStep(viewer);
}

/**
 * Whether someone may know of every person. To others a person exists only once a recipe
 * of theirs is published: a name on its own would give away that a draft is waiting.
 */
export function canSeeEveryPerson(viewer: Viewer | undefined): boolean {
  return visibleRecipeStatuses(viewer).includes("draft");
}

/** Changing what the book says about a person, and deleting one who has no recipes. */
export function canManagePeople(viewer: Viewer | undefined): boolean {
  return canAdminister(viewer);
}

/** Entering a recipe, and adding the person it comes from when they are new. */
export function canAddRecipes(viewer: Viewer | undefined): boolean {
  return viewer?.role === "contributor" || canAdminister(viewer);
}

/**
 * Changing a recipe's text, publishing it and taking it back to a draft: whoever entered it,
 * while they may still add recipes, and the admin. `enteredBy` is null when no account entered it.
 */
export function canEditRecipe(viewer: Viewer | undefined, recipe: { enteredBy: number | null }): boolean {
  if (!viewer) return false;
  return canAdminister(viewer) || (canAddRecipes(viewer) && recipe.enteredBy === viewer.id);
}

/** Deleting a recipe, draft or published: whoever may edit it. */
export function canDeleteRecipe(viewer: Viewer | undefined, recipe: { enteredBy: number | null }): viewer is Viewer {
  return canEditRecipe(viewer, recipe);
}

/** Reading the earlier versions of a recipe and restoring one. Whoever edits only writes new ones. */
export function canRestoreVersions(viewer: Viewer | undefined): boolean {
  return canAdminister(viewer);
}

/** Adding, ordering, captioning and removing a recipe's photos: whoever may edit it. */
export function canChangePhotos(viewer: Viewer | undefined, recipe: { enteredBy: number | null }): boolean {
  return canEditRecipe(viewer, recipe);
}

/**
 * Adding, replacing and removing a person's photo: the admin and, while they may still add recipes,
 * whoever entered a recipe of theirs, unless someone else added the photo they have now.
 * `photo` is undefined when they have none, and `addedBy` is null when nobody knows.
 */
export function canChangePersonPhoto(
  viewer: Viewer | undefined,
  hasEnteredTheirRecipe: boolean,
  photo: { addedBy: number | null } | undefined,
): boolean {
  if (!viewer) return false;
  const isFreeToThem = photo === undefined || photo.addedBy === viewer.id;
  return canAdminister(viewer) || (canAddRecipes(viewer) && hasEnteredTheirRecipe && isFreeToThem);
}

/** Reading and writing comments. A visitor is not even told that there are any. */
export function canComment(viewer: Viewer | undefined): viewer is Viewer {
  return viewer !== undefined && !mustSetUpSecondStep(viewer);
}

/** Nobody puts words in someone else's mouth, not even the admin. */
export function canEditComment(viewer: Viewer | undefined, authorId: number): viewer is Viewer {
  return canComment(viewer) && viewer.id === authorId;
}

export function canDeleteComment(viewer: Viewer | undefined, authorId: number): boolean {
  return canEditComment(viewer, authorId) || canAdminister(viewer);
}

/**
 * Seeing meals, posting one, and reading and writing the comments on it. They have photos, names
 * and days of the family, so a visitor is not even told that there are any.
 */
export function canSeeMeals(viewer: Viewer | undefined): viewer is Viewer {
  return viewer !== undefined && !mustSetUpSecondStep(viewer);
}

/** Changing and deleting a meal, and adding and removing its photos: whoever posted it, and the admin. */
export function canChangeMeal(viewer: Viewer | undefined, meal: { postedBy: number }): viewer is Viewer {
  return canSeeMeals(viewer) && (viewer.id === meal.postedBy || canAdminister(viewer));
}

/** Inviting people, and changing, disabling or resetting accounts. */
export function canManageAccounts(viewer: Viewer | undefined): boolean {
  return canAdminister(viewer);
}

/** Seeing what was deleted, and bringing it back. */
export function canOpenTrash(viewer: Viewer | undefined): boolean {
  return canAdminister(viewer);
}

/** Asking for something new on the site. Only the admin reads what others asked for. */
export function canRequestFeatures(viewer: Viewer | undefined): viewer is Viewer {
  return viewer !== undefined && !mustSetUpSecondStep(viewer);
}

export function canManageFeatureRequests(viewer: Viewer | undefined): boolean {
  return canAdminister(viewer);
}
