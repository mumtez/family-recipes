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
Someone with an account who can comment, rate and keep favorites, but not enter recipes.

**Contributor**:
Someone invited to sign in and enter recipes, often on behalf of a person.
_Avoid_: User, author

**Admin**:
The contributor who runs the site and invites the others.

**Catalog**:
The browsable collection of all recipes, from every person.
_Avoid_: Index, library

**Feature request**:
Something a person with an account would like the site to do. Only an admin can read it.
