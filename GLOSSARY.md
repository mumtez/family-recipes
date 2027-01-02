# Family Recipes

A website that keeps a family's recipes, each one credited to the relative it comes from.

## Language

**Recipe**:
One person's way of making a dish. Two people's versions of the same dish are two recipes.

**Draft**:
A recipe that is not finished yet. Only people who are signed in can see it.

**Trash**:
Where a deleted recipe waits for 30 days, hidden from everyone but the admin, who can restore it. After that it is removed for good.
_Avoid_: Archive, bin

**Person**:
The relative a recipe comes from. A person does not need to be able to sign in.
_Avoid_: Author, user, owner

**Visitor**:
Anyone reading the site without signing in.
_Avoid_: Guest, anonymous user

**Account**:
What someone signs in with. Every account has one role: member, contributor or admin.
_Avoid_: User, profile

**Member**:
Someone with an account who can comment, rate, keep favorites and post meals, but not enter recipes.

**Contributor**:
Someone invited to sign in and enter recipes, often on behalf of a person.
_Avoid_: User, author

**Admin**:
The contributor who runs the site and invites the others.

**Catalog**:
The browsable collection of all recipes, from every person.
_Avoid_: Index, library

**Meal**:
What some of the family ate together on a certain day, posted by someone with an account. Only people who are signed in can see it.
_Avoid_: Post, event

**Tagged**:
Said to have been at a meal. Only someone with an account can be tagged.
_Avoid_: Guest, attendee

**Chef**:
The account of whoever cooked a recipe for a certain meal. Not necessarily the person the recipe comes from.
_Avoid_: Cook

**Feature request**:
Something a person with an account would like the site to do. Only an admin can read it.
