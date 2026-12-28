## v0.8.9

No breaking changes. No changes to the public API.

## v0.8.9

No breaking changes. 1 new command group, 16 new commands, 22 new optional flags, 12 compatible type
changes.

## v0.8.8

No breaking changes. 2 new commands.

## v0.8.7

No breaking changes. 4 new optional flags.

## v0.8.6

No breaking changes. 7 new command groups, 48 new commands.

## v0.8.5

No breaking changes. 10 new commands, 1 compatible type change.

## v0.8.4

Adds 36 command groups for APIs that were already live when 0.8.3 shipped but missing from it
(classifications, documents, news, pipeline, signals, visits).

No breaking changes. 36 new command groups, 244 new commands, 6 new optional flags, 4 compatible
type changes.

## v0.8.3
- New: DELETE /v1/auth/oauth/sales/connections/{id}
- New: DELETE /v1/company/brand-profiles/{key}
- New: DELETE /v1/company/brand-profiles/{key}/assets/{slot}
- New: DELETE /v1/company/certificates/{key}
- New: DELETE /v1/company/certificates/{key}/document
- New: DELETE /v1/company/legal-entities/{key}
- New: DELETE /v1/customers/customer-groups/{id}
- New: DELETE /v1/customers/legal-forms/{id}
- New: DELETE /v1/documents/catalog-profiles/{id}
- New: DELETE /v1/documents/catalogs/{id}
- New: DELETE /v1/documents/material-categories/{id}
- New: DELETE /v1/documents/materials/{id}
- New: DELETE /v1/sales-reps/my/photo
- New: DELETE /v1/sales-reps/reps/{id}/photo
- New: GET /v1/auth/oauth/sales/connections
- New: GET /v1/carts/for-organization
- New: GET /v1/company/brand
- New: GET /v1/company/brand-profiles
- New: GET /v1/company/brand-profiles/{key}
- New: GET /v1/company/brand-profiles/{key}/usages
- New: GET /v1/company/certificates
- New: GET /v1/company/certificates/{key}
- New: GET /v1/company/certificates/{key}/document
- New: GET /v1/company/entities
- New: GET /v1/company/legal-entities
- New: GET /v1/company/legal-entities/{key}
- New: GET /v1/company/legal-entities/{key}/usages
- New: GET /v1/company/profile
- New: GET /v1/company/public
- New: GET /v1/company/revisions
- New: GET /v1/customers/customer-groups
- New: GET /v1/customers/customer-groups/{id}
- New: GET /v1/customers/legal-forms
- New: GET /v1/customers/legal-forms/{id}
- New: GET /v1/customers/my/preferences
- New: GET /v1/documents/catalog-profiles
- New: GET /v1/documents/catalogs
- New: GET /v1/documents/catalogs/{id}
- New: GET /v1/documents/catalogs/{id}/marks
- New: GET /v1/documents/catalogs/{id}/versions
- New: GET /v1/documents/catalogs/{id}/versions/{version_id}/pages
- New: GET /v1/documents/catalogs/{id}/versions/{version_id}/pages/{page}
- New: GET /v1/documents/catalogs/by-sku/{sku}
- New: GET /v1/documents/material-categories
- New: GET /v1/documents/material-categories/{id}
- New: GET /v1/documents/material-shares
- New: GET /v1/documents/materials
- New: GET /v1/documents/materials/{id}
- New: GET /v1/inventories/stores
- New: GET /v1/promotions/sales/promotions
- New: GET /v1/promotions/sales/promotions/{id}/customers
- New: GET /v1/sales-reps/my/colleagues
- New: GET /v1/sales-reps/my/profile
- New: GET /v1/settings/portals
- New: GET /v1/visits/activities
- New: GET /v1/visits/activities/{id}
- New: PATCH /v1/company/brand-profiles/{key}
- New: PATCH /v1/company/certificates/{key}
- New: PATCH /v1/company/legal-entities/{key}
- New: PATCH /v1/company/profile
- New: POST /v1/company/brand-profiles
- New: POST /v1/company/brand-profiles/{key}/default
- New: POST /v1/company/brand-profiles/{key}/restore
- New: POST /v1/company/certificates
- New: POST /v1/company/legal-entities
- New: POST /v1/company/legal-entities/{key}/default
- New: POST /v1/customers/customer-groups
- New: POST /v1/customers/legal-forms
- New: POST /v1/documents/catalog-profiles
- New: POST /v1/documents/catalogs
- New: POST /v1/documents/catalogs/{id}/link
- New: POST /v1/documents/catalogs/{id}/restore
- New: POST /v1/documents/catalogs/{id}/versions
- New: POST /v1/documents/catalogs/{id}/versions/{version_id}/publish
- New: POST /v1/documents/catalogs/{id}/versions/{version_id}/recognize
- New: POST /v1/documents/catalogs/trash/empty
- New: POST /v1/documents/catalogs/trash/purge
- New: POST /v1/documents/material-categories
- New: POST /v1/documents/material-categories/{id}/make-default
- New: POST /v1/documents/material-shares/{id}/revoke
- New: POST /v1/documents/material-shares/open
- New: POST /v1/documents/materials
- New: POST /v1/documents/materials/{id}/link
- New: POST /v1/documents/materials/{id}/replace
- New: POST /v1/documents/materials/{id}/restore
- New: POST /v1/documents/materials/{id}/shares
- New: POST /v1/documents/materials/trash/empty
- New: POST /v1/documents/materials/trash/purge
- New: POST /v1/visits/activities
- New: PUT /v1/company/brand-profiles/{key}/assets/{slot}
- New: PUT /v1/company/certificates/{key}/document
- New: PUT /v1/customers/customer-groups/{id}
- New: PUT /v1/customers/legal-forms/{id}
- New: PUT /v1/customers/my/preferences
- New: PUT /v1/documents/catalog-profiles/{id}
- New: PUT /v1/documents/catalogs/{id}
- New: PUT /v1/documents/catalogs/{id}/versions/{version_id}/pages/{page}
- New: PUT /v1/documents/material-categories/{id}
- New: PUT /v1/documents/materials/{id}
- New: PUT /v1/sales-reps/my/photo
- New: PUT /v1/sales-reps/reps/{id}/photo
- 33 operations changed

## v0.9.0
- Breaking: marketing-consents confirm and withdraw, quotes review and quotes number-range defaults now take only the flags those endpoints accept
- Regenerated from the latest API specification

## v0.8.2
- New: GET /v1/marketplace/installed
- New: POST /v1/connect/tokens
- 1 operation changed

## v0.8.1
- Breaking: GET /v1/sales-reps/reps (parameter may_act_for_buyers (query) removed)
- Breaking: POST /v1/sales-reps/reps (body field may_act_for_buyers removed)
- Breaking: PUT /v1/sales-reps/reps/{id} (body field may_act_for_buyers removed)
- 497 operations changed

## v0.8.0
- Node packages moved to /integrations/packages (listPackages, getPackage, …)
- New Integration Studio operations under /integrations: workflows, runs, triggers, schedules, templates, nodes, credentials, secrets, dead letters (PE-1670)

## v0.7.12
- Breaking: GET /v1/reviews/reviews (parameter author_first_name (query) removed, parameter author_last_name (query) removed, parameter body (query) removed, +5 more)
- Breaking: POST /v1/customers/auth/mfa/challenge (new required body field session_secret, body field user_id removed)
- Breaking: POST /v1/products (body field completeness removed)
- Breaking: POST /v1/products/categories (body field path removed)
- Breaking: POST /v1/quotes/number-ranges (body field id removed, body field tenant_id removed)
- Breaking: PUT /v1/customers/auth/otp (new required body field email, body field user_id removed)
- Breaking: PUT /v1/products/{id} (body field completeness removed)
- Breaking: PUT /v1/products/categories/{id} (body field path removed)
- Breaking: PUT /v1/quotes/number-ranges/{id} (body field tenant_id removed)
- New: DELETE /v1/forms/{id}/preview-grants/{grant_id}
- New: DELETE /v1/links/links/{link}
- New: DELETE /v1/links/qr/colors/{color}
- New: DELETE /v1/links/qr/designs/{design}
- New: DELETE /v1/links/qr/designs/{design}/logo
- New: DELETE /v1/mailings/variants/{id}
- New: DELETE /v1/orderlists/items/{id}
- New: DELETE /v1/prices/entries/{id}
- New: DELETE /v1/procurement/purchase-requests/{id}
- New: DELETE /v1/products/badge_assignments/{id}
- New: DELETE /v1/products/badges/{id}
- New: DELETE /v1/products/setup/{key}
- New: GET /v1/ads/campaigns/{campaign_id}/spend
- New: GET /v1/ads/campaigns/spend
- New: GET /v1/ads/summary
- New: GET /v1/audiences/audiences/{id}/reach
- New: GET /v1/audiences/audiences/{id}/usage
- New: GET /v1/audiences/summary
- New: GET /v1/auth/session
- New: GET /v1/auth/tenants/{slug}
- New: GET /v1/campaigns/assignees
- New: GET /v1/campaigns/campaigns/{id}/results
- New: GET /v1/campaigns/campaigns/{id}/workspace
- New: GET /v1/campaigns/summary
- New: GET /v1/forms/{id}/after-submit
- New: GET /v1/forms/{id}/checklist
- New: GET /v1/forms/{id}/figures
- New: GET /v1/forms/{id}/preview-grants
- New: GET /v1/forms/{id}/share
- New: GET /v1/forms/blocks
- New: GET /v1/forms/summary
- New: GET /v1/journeys/journeys/{id}/story
- New: GET /v1/journeys/summary
- New: GET /v1/links/hosts
- New: GET /v1/links/links
- New: GET /v1/links/links/{link}
- New: GET /v1/links/links/{link}/qr
- New: GET /v1/links/links/{link}/qr/check
- New: GET /v1/links/links/{link}/stats
- New: GET /v1/links/me
- New: GET /v1/links/qr/colors
- New: GET /v1/links/qr/designs
- New: GET /v1/loyalty/programs/{id}/checklist
- New: GET /v1/loyalty/programs/{id}/near-next-tier
- New: GET /v1/loyalty/programs/{id}/preview
- New: GET /v1/loyalty/summary
- New: GET /v1/mailings/mailings/{id}/ab-split
- New: GET /v1/mailings/mailings/{id}/ab-test
- New: GET /v1/mailings/mailings/{id}/inbox
- New: GET /v1/mailings/summary
- New: GET /v1/mailings/templates
- New: GET /v1/marketing-consents/consent-texts/suggestion
- New: GET /v1/marketing-consents/overview
- New: GET /v1/marketing-consents/summary
- New: GET /v1/orderlists/preferences/{contact_id}
- New: GET /v1/orders/savings
- New: GET /v1/pages/pages/bundles
- New: GET /v1/products/assets/{id}/usage
- New: GET /v1/products/badge_assignments
- New: GET /v1/products/badge_assignments/{id}
- New: GET /v1/products/badges
- New: GET /v1/products/badges/{id}
- New: GET /v1/products/categories/{category_id}/products
- New: GET /v1/products/product_badges
- New: GET /v1/products/product_badges/{id}
- New: GET /v1/promotions/products
- New: GET /v1/promotions/revenue
- New: GET /v1/promotions/summary
- New: GET /v1/reviews/summary
- New: GET /v1/sales-reps/my/customers
- New: GET /v1/sales-reps/my/customers/{organization_id}/contacts
- New: GET /v1/sales-reps/my/reps
- New: GET /v1/settings/storefronts
- New: GET /v1/settings/team
- New: GET /v1/tag-manager/theme-events
- New: GET /v1/tag-manager/vocabularies/{name}
- New: PATCH /v1/links/hosts/{host}
- New: PATCH /v1/links/links/{link}
- New: PATCH /v1/links/qr/colors/{color}
- New: PATCH /v1/links/qr/designs/{design}
- New: PATCH /v1/pages/templates/{id}
- New: POST /v1/audiences/reach
- New: POST /v1/auth/devices/remove
- New: POST /v1/auth/logout
- New: POST /v1/auth/token
- New: POST /v1/campaigns/campaigns/{id}/collect
- New: POST /v1/documents/documents/{id}/restore
- New: POST /v1/documents/documents/trash/empty
- New: POST /v1/documents/documents/trash/purge
- New: POST /v1/forms/{id}/preview-grant
- New: POST /v1/inventories/stock/migrate-products
- New: POST /v1/journeys/templates/defaults
- New: POST /v1/journeys/templates/ensure
- New: POST /v1/links/links
- New: POST /v1/links/qr/colors
- New: POST /v1/links/qr/designs
- New: POST /v1/links/qr/designs/{design}/logo
- New: POST /v1/loyalty/programs/{id}/start
- New: POST /v1/mailings/variants
- New: POST /v1/mailings/variants/{id}/win
- New: POST /v1/marketing-consents/contacts/link/run
- New: POST /v1/marketing-consents/setup/consent-texts
- New: POST /v1/marketing-consents/subscriptions/{id}/create-contact
- New: POST /v1/marketing-consents/subscriptions/{id}/link-contact
- New: POST /v1/markets/{id}/activate
- New: POST /v1/orderlists/backfill-owner-names
- New: POST /v1/orderlists/items
- New: POST /v1/orderlists/promotion-digest
- New: POST /v1/orders/import
- New: POST /v1/orders/migrations/line-count
- New: POST /v1/orders/migrations/return-positions
- New: POST /v1/pages/pages/{id}/purge
- New: POST /v1/pages/pages/publish-source-translations
- New: POST /v1/pages/pages/trash/empty
- New: POST /v1/payments/methods/cleanup
- New: POST /v1/prices/entries
- New: POST /v1/prices/entries/migrate-products
- New: POST /v1/procurement/purchase-requests/import
- New: POST /v1/products/badge_assignments
- New: POST /v1/products/badges
- New: POST /v1/products/badges/{id}/assign
- New: POST /v1/products/badges/{id}/rules/preview
- New: POST /v1/products/badges/{id}/unassign
- New: POST /v1/products/badges/recompute
- New: POST /v1/products/badges/resolve
- New: POST /v1/products/families/{id}/completeness
- New: POST /v1/products/manufacturers/{id}/merge
- New: POST /v1/products/manufacturers/resolve
- New: POST /v1/products/release-migration
- New: POST /v1/products/thumbnails/refresh
- New: POST /v1/quotes/follow-ups/sync
- New: POST /v1/reviews/reviews/backfill-products
- New: POST /v1/reviews/reviews/publish-pending
- New: POST /v1/sales-reps/acting/{id}/end
- New: POST /v1/sales-reps/auth/login
- New: POST /v1/sales-reps/auth/logout
- New: POST /v1/sales-reps/auth/magic-link
- New: POST /v1/sales-reps/auth/me
- New: POST /v1/sales-reps/auth/mfa/challenge
- New: POST /v1/sales-reps/auth/otp
- New: POST /v1/sales-reps/auth/recovery
- New: POST /v1/sales-reps/my/acting/leave
- New: POST /v1/sales-reps/my/customers/{organization_id}/contacts/{contact_id}/act
- New: POST /v1/sales-reps/principal/resolve
- New: POST /v1/sales-reps/reps/{id}/identity
- New: POST /v1/sales-reps/reps/{id}/invite
- New: PUT /v1/auth/devices
- New: PUT /v1/consent-manager/banner/{id}
- New: PUT /v1/customers/contact_events/{id}
- New: PUT /v1/mailings/variants/{id}
- New: PUT /v1/orderlists/items/{id}
- New: PUT /v1/orderlists/preferences/{contact_id}
- New: PUT /v1/prices/entries/{id}
- New: PUT /v1/products/badge_assignments/{id}
- New: PUT /v1/products/badges/{id}
- New: PUT /v1/products/setup/{key}
- New: PUT /v1/sales-reps/auth/invitation
- New: PUT /v1/sales-reps/auth/magic-link
- New: PUT /v1/sales-reps/auth/mfa/challenge
- New: PUT /v1/sales-reps/auth/otp
- New: PUT /v1/sales-reps/auth/recovery
- New: PUT /v1/sales-reps/my/profile
- 122 operations changed

## v0.7.11
- Add 'cube lint': check a Cube against the published schemas and the release rules

## v0.7.10
- New: DELETE /v1/integrations/{integrationId}
- New: DELETE /v1/sites/{siteId}/publish
- New: GET /v1/apps/{functionId}/releases
- New: GET /v1/cubes/{cubeId}/releases
- New: GET /v1/integrations
- New: GET /v1/integrations/{integrationId}
- New: GET /v1/integrations/{integrationId}/deployments
- New: GET /v1/integrations/{integrationId}/deployments/{deploymentId}
- New: GET /v1/integrations/{integrationId}/releases
- New: GET /v1/sites/{siteId}/releases
- New: POST /v1/apps/{functionId}/releases/accept
- New: POST /v1/apps/releases/rebuild
- New: POST /v1/cubes/{cubeId}/releases/accept
- New: POST /v1/cubes/{cubeId}/releases/rebuild
- New: POST /v1/integrations
- New: POST /v1/integrations/{integrationId}/deployments
- New: POST /v1/integrations/{integrationId}/deployments/vcs
- New: POST /v1/integrations/{integrationId}/releases/accept
- New: POST /v1/integrations/{integrationId}/releases/rebuild
- New: POST /v1/sites/{siteId}/publish
- New: POST /v1/sites/{siteId}/releases/accept
- New: PUT /v1/integrations/{integrationId}
- 7 operations changed

## v0.7.9
- Fixes the release pipeline: v0.7.8 never reached npm or Homebrew.

## v0.7.8
- New: DELETE /v1/cubes/{cubeId}, GET /v1/cubes, GET /v1/cubes/{cubeId}, GET /v1/cubes/{cubeId}/deployments and 5 more. Regenerated from the latest API specification.

## v0.7.7
- Add Cube commands: create cube, deploy cube, preview cube, and --cube-id on release status and preview accept

## v0.7.6
- Regenerated from the latest API specification

## v0.7.5
- Regenerated from the latest API specification

## v0.7.4
- CI checks on every pull request, publish behind the checks, Dependabot security updates and a committed branch ruleset

## v0.7.3
- CI checks on every pull request, publish behind the checks, Dependabot security updates and a committed branch ruleset

## v0.7.2
- CI checks on every pull request, publish behind the checks, Dependabot security updates and a committed branch ruleset

## v0.7.1
- Regenerated from the latest API specification

## v0.7.0
- Regenerated from the latest API specification

## v0.6.3
- Regenerated from the latest API specification

## v0.6.2
- Regenerated from the latest API specification

## v0.6.1
- Added a tenant picker to tenants use; fixed tenants current returning empty output in the TUI and under --json/--quiet

## v0.6.0
- orderlists to-order and some flags were removed (for example --vat-id, --tax-class, --filter on several lists); new consent-manager, tag-manager, documents and sales-reps commands; flags that clash with global options are now prefixed, for example --delivery-token

## v0.5.0
- fix --tenant flag handling

## v0.4.1
- Regenerated from the latest API specification

## v0.4.0
- fix app deployment

## v0.3.0
- add watchers and watchlist

## v0.2.1
- Regenerated from the latest API specification

## v0.2.0
- TUI

## v0.1.1
- add --global flag to skills

## v0.1.0
- skills; scaffolding; interactive REPL mode; cli is fully searchable now; 

## v0.0.9
- Regenerated from the latest API specification

## v0.0.8
- Regenerated from the latest API specification

## v0.0.7
- Regenerated from the latest API specification

## v0.0.6
- Regenerated from the latest API specification

## v0.0.5
- Regenerated from the latest API specification

## v0.0.4
- Regenerated from the latest API specification

## v0.0.3
- Regenerated from the latest API specification

## v0.0.2
- Regenerated from the latest API specification

## v0.0.1
- Initial release
