# Forest sign-in screen

## Included

- New `/signin` design following the approved forest-and-river mockup:
  edge-to-edge photography, translucent forest-green panel, Douglas fir,
  compact brand identity and provider buttons.
- `/unauthorized` uses the same visual system without losing the precise
  reason access is denied and the existing sign-out action.
- `/request-access` explains how to obtain the provider identity code
  required by the existing workspace administration process. It does
  **not** send invitations or claim a request has been submitted.
- Unauthorized users attempting to open Portfolio, Maintenance or a
  property profile reach `/signin` if unauthenticated, or
  `/unauthorized` if authenticated but without workspace membership.
- No database/authentication-provider configuration changes and no
  new npm packages.

## Background image delivery

The exact original Pine Watt Unsplash photograph was supplied in the chat.
This repository change sets CSS to `/images/wabisabi-forest.webp`
with a remote fallback to a matching hosted image during local development.
The owner should add the **binary** asset at that path through GitHub
Desktop, as the GitHub text-file connector cannot commit binary uploads.

After the binary image is committed to the branch, remove the external
fallback from the `.auth-landing` `background-image` declaration in
`src/app/globals.css` if required for production independence.

## Acceptance

1. Open `http://localhost:3000/signin` and verify the forest,
   translucent panel, logo and responsive button arrangement.
2. Check `/request-access`: it should explain the identity-code
   onboarding process without implying an automatic request.
3. In the local dev bypass, `/unauthorized` should display the
   correct signed-in but unassigned state.
4. At mobile widths, verify no horizontal overflow; buttons are
   usable and focus indicators remain visible.
5. Microsoft and Google buttons preserve the original Azure
   `/.auth/login` paths. Those paths work only after the identity
   providers are configured in Azure App Service.
6. Run `npm run check`, `npm run build`, and check the Dev deployment.
   These remain required; code-level checks alone are insufficient.

Photo: Pine Watt / Unsplash, `2Hzmz15wGik`.
