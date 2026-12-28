#! /usr/bin/env node

import 'dotenv/config';

/** Required to set max width of the help commands */
const oldWidth = process.stdout.columns;
process.stdout.columns = 100;
/** ---------------------------------------------- */

import { program } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';

import packageJson from './package.json' with { type: 'json' };
import { commandDescriptions, cliConfig, parseInteger, parseOutputFormat, parseFields, renderContextBanner } from './lib/parser.js';
import { resolveCommandArgv } from './lib/command-picker.js';
import { resolveAliases } from './lib/alias.js';
import { globalConfig } from './lib/config.js';
import { enableRequestSpinner, disableRequestSpinner } from './lib/spinner.js';
import { getLatestVersion, compareVersions } from './lib/utils.js';
import inquirerSearchList from 'inquirer-search-list';

import { client } from './lib/commands/generic.js';
import { login, logout, whoami, migrate, register } from './lib/commands/generic.js';
import { types } from './lib/commands/types.js';
import { update } from './lib/commands/update.js';
import { generate } from './lib/commands/generate.js';
import { tenants } from './lib/commands/tenants.js';
import { alias } from './lib/alias.js';
import { status } from './lib/commands/status.js';
import { repl } from './lib/commands/repl.js';
import { tui } from './lib/commands/tui.js';
import { watch } from './lib/commands/watch.js';
import { commandGroups } from './lib/commands/groups.js';

import { health as healthService } from './lib/commands/services/health.js';
import { adsAccounts as adsAccountsService } from './lib/commands/services/ads-accounts.js';
import { adsSpend as adsSpendService } from './lib/commands/services/ads-spend.js';
import { adsSyncs as adsSyncsService } from './lib/commands/services/ads-syncs.js';
import { adsLinks as adsLinksService } from './lib/commands/services/ads-links.js';
import { adsRules as adsRulesService } from './lib/commands/services/ads-rules.js';
import { adsPlatforms as adsPlatformsService } from './lib/commands/services/ads-platforms.js';
import { adsConversions as adsConversionsService } from './lib/commands/services/ads-conversions.js';
import { adsFeeds as adsFeedsService } from './lib/commands/services/ads-feeds.js';
import { adsJobs as adsJobsService } from './lib/commands/services/ads-jobs.js';
import { adsVocabularies as adsVocabulariesService } from './lib/commands/services/ads-vocabularies.js';
import { apps as appsService } from './lib/commands/services/apps.js';
import { audiencesAudiences as audiencesAudiencesService } from './lib/commands/services/audiences-audiences.js';
import { audiencesMembers as audiencesMembersService } from './lib/commands/services/audiences-members.js';
import { audiencesRules as audiencesRulesService } from './lib/commands/services/audiences-rules.js';
import { audit as auditService } from './lib/commands/services/audit.js';
import { auth as authService } from './lib/commands/services/auth.js';
import { avatars as avatarsService } from './lib/commands/services/avatars.js';
import { campaignsAssets as campaignsAssetsService } from './lib/commands/services/campaigns-assets.js';
import { campaignsTasks as campaignsTasksService } from './lib/commands/services/campaigns-tasks.js';
import { campaignsAttribution as campaignsAttributionService } from './lib/commands/services/campaigns-attribution.js';
import { campaignsBudgets as campaignsBudgetsService } from './lib/commands/services/campaigns-budgets.js';
import { campaignsCalendar as campaignsCalendarService } from './lib/commands/services/campaigns-calendar.js';
import { campaignsCampaigns as campaignsCampaignsService } from './lib/commands/services/campaigns-campaigns.js';
import { campaignsSpend as campaignsSpendService } from './lib/commands/services/campaigns-spend.js';
import { campaignsTouches as campaignsTouchesService } from './lib/commands/services/campaigns-touches.js';
import { campaignsVocabularies as campaignsVocabulariesService } from './lib/commands/services/campaigns-vocabularies.js';
import { carts as cartsService } from './lib/commands/services/carts.js';
import { cartsIo as cartsIoService } from './lib/commands/services/carts-io.js';
import { cartsItems as cartsItemsService } from './lib/commands/services/carts-items.js';
import { channels as channelsService } from './lib/commands/services/channels.js';
import { classificationsCustomClasses as classificationsCustomClassesService } from './lib/commands/services/classifications-custom-classes.js';
import { classificationsCustomFeatures as classificationsCustomFeaturesService } from './lib/commands/services/classifications-custom-features.js';
import { classificationsDelivery as classificationsDeliveryService } from './lib/commands/services/classifications-delivery.js';
import { classificationsStandards as classificationsStandardsService } from './lib/commands/services/classifications-standards.js';
import { classificationsHidden as classificationsHiddenService } from './lib/commands/services/classifications-hidden.js';
import { classificationsLabelOverrides as classificationsLabelOverridesService } from './lib/commands/services/classifications-label-overrides.js';
import { classificationsMappings as classificationsMappingsService } from './lib/commands/services/classifications-mappings.js';
import { classificationsReleases as classificationsReleasesService } from './lib/commands/services/classifications-releases.js';
import { classificationsSystems as classificationsSystemsService } from './lib/commands/services/classifications-systems.js';
import { classificationsUsedValues as classificationsUsedValuesService } from './lib/commands/services/classifications-used-values.js';
import { company as companyService } from './lib/commands/services/company.js';
import { connect as connectService } from './lib/commands/services/connect.js';
import { consentManagerPolicy as consentManagerPolicyService } from './lib/commands/services/consent-manager-policy.js';
import { consentManagerRegistry as consentManagerRegistryService } from './lib/commands/services/consent-manager-registry.js';
import { consentManagerDelivery as consentManagerDeliveryService } from './lib/commands/services/consent-manager-delivery.js';
import { consentManagerRecords as consentManagerRecordsService } from './lib/commands/services/consent-manager-records.js';
import { costCenters as costCentersService } from './lib/commands/services/cost-centers.js';
import { cubes as cubesService } from './lib/commands/services/cubes.js';
import { customersOrganizations as customersOrganizationsService } from './lib/commands/services/customers-organizations.js';
import { customersValueLists as customersValueListsService } from './lib/commands/services/customers-value-lists.js';
import { customers as customersService } from './lib/commands/services/customers.js';
import { customersLeads as customersLeadsService } from './lib/commands/services/customers-leads.js';
import { customersContacts as customersContactsService } from './lib/commands/services/customers-contacts.js';
import { customersFollowUps as customersFollowUpsService } from './lib/commands/services/customers-follow-ups.js';
import { customersRoles as customersRolesService } from './lib/commands/services/customers-roles.js';
import { customersSegments as customersSegmentsService } from './lib/commands/services/customers-segments.js';
import { documentsCatalogs as documentsCatalogsService } from './lib/commands/services/documents-catalogs.js';
import { documentsRegister as documentsRegisterService } from './lib/commands/services/documents-register.js';
import { documentsKinds as documentsKindsService } from './lib/commands/services/documents-kinds.js';
import { documentsMaterials as documentsMaterialsService } from './lib/commands/services/documents-materials.js';
import { events as eventsService } from './lib/commands/services/events.js';
import { forms as formsService } from './lib/commands/services/forms.js';
import { helpAnchors as helpAnchorsService } from './lib/commands/services/help-anchors.js';
import { helpArticles as helpArticlesService } from './lib/commands/services/help-articles.js';
import { helpChecklists as helpChecklistsService } from './lib/commands/services/help-checklists.js';
import { helpOnboarding as helpOnboardingService } from './lib/commands/services/help-onboarding.js';
import { helpContent as helpContentService } from './lib/commands/services/help-content.js';
import { helpMy as helpMyService } from './lib/commands/services/help-my.js';
import { helpTours as helpToursService } from './lib/commands/services/help-tours.js';
import { integrations as integrationsService } from './lib/commands/services/integrations.js';
import { inventoriesStock as inventoriesStockService } from './lib/commands/services/inventories-stock.js';
import { inventoriesReservations as inventoriesReservationsService } from './lib/commands/services/inventories-reservations.js';
import { inventoriesLocations as inventoriesLocationsService } from './lib/commands/services/inventories-locations.js';
import { io as ioService } from './lib/commands/services/io.js';
import { journeysTimeline as journeysTimelineService } from './lib/commands/services/journeys-timeline.js';
import { journeysEnrollments as journeysEnrollmentsService } from './lib/commands/services/journeys-enrollments.js';
import { journeysJourneys as journeysJourneysService } from './lib/commands/services/journeys-journeys.js';
import { journeysStats as journeysStatsService } from './lib/commands/services/journeys-stats.js';
import { journeysSteps as journeysStepsService } from './lib/commands/services/journeys-steps.js';
import { journeysJobs as journeysJobsService } from './lib/commands/services/journeys-jobs.js';
import { journeysWatches as journeysWatchesService } from './lib/commands/services/journeys-watches.js';
import { journeysTemplates as journeysTemplatesService } from './lib/commands/services/journeys-templates.js';
import { journeysVersions as journeysVersionsService } from './lib/commands/services/journeys-versions.js';
import { journeysVocabularies as journeysVocabulariesService } from './lib/commands/services/journeys-vocabularies.js';
import { links as linksService } from './lib/commands/services/links.js';
import { locale as localeService } from './lib/commands/services/locale.js';
import { loyaltyBonus as loyaltyBonusService } from './lib/commands/services/loyalty-bonus.js';
import { loyaltyMemberships as loyaltyMembershipsService } from './lib/commands/services/loyalty-memberships.js';
import { loyaltyPoints as loyaltyPointsService } from './lib/commands/services/loyalty-points.js';
import { loyaltyPrograms as loyaltyProgramsService } from './lib/commands/services/loyalty-programs.js';
import { loyaltyJobs as loyaltyJobsService } from './lib/commands/services/loyalty-jobs.js';
import { loyaltyReferrals as loyaltyReferralsService } from './lib/commands/services/loyalty-referrals.js';
import { loyaltyRewards as loyaltyRewardsService } from './lib/commands/services/loyalty-rewards.js';
import { loyaltyTiers as loyaltyTiersService } from './lib/commands/services/loyalty-tiers.js';
import { loyaltyVocabularies as loyaltyVocabulariesService } from './lib/commands/services/loyalty-vocabularies.js';
import { mailingsBlocks as mailingsBlocksService } from './lib/commands/services/mailings-blocks.js';
import { mailingsAnalysis as mailingsAnalysisService } from './lib/commands/services/mailings-analysis.js';
import { mailingsHealth as mailingsHealthService } from './lib/commands/services/mailings-health.js';
import { mailingsMailings as mailingsMailingsService } from './lib/commands/services/mailings-mailings.js';
import { mailingsRecipients as mailingsRecipientsService } from './lib/commands/services/mailings-recipients.js';
import { mailingsSend as mailingsSendService } from './lib/commands/services/mailings-send.js';
import { mailingsTemplates as mailingsTemplatesService } from './lib/commands/services/mailings-templates.js';
import { mailingsVariants as mailingsVariantsService } from './lib/commands/services/mailings-variants.js';
import { mailingsVocabularies as mailingsVocabulariesService } from './lib/commands/services/mailings-vocabularies.js';
import { marketingConsentsSubscriptions as marketingConsentsSubscriptionsService } from './lib/commands/services/marketing-consents-subscriptions.js';
import { marketingConsentsEvidence as marketingConsentsEvidenceService } from './lib/commands/services/marketing-consents-evidence.js';
import { marketingConsentsTypes as marketingConsentsTypesService } from './lib/commands/services/marketing-consents-types.js';
import { marketplace as marketplaceService } from './lib/commands/services/marketplace.js';
import { markets as marketsService } from './lib/commands/services/markets.js';
import { messaging as messagingService } from './lib/commands/services/messaging.js';
import { newsAnnouncements as newsAnnouncementsService } from './lib/commands/services/news-announcements.js';
import { newsAudiences as newsAudiencesService } from './lib/commands/services/news-audiences.js';
import { newsMessages as newsMessagesService } from './lib/commands/services/news-messages.js';
import { newsFeed as newsFeedService } from './lib/commands/services/news-feed.js';
import { newsPreferences as newsPreferencesService } from './lib/commands/services/news-preferences.js';
import { orderlists as orderlistsService } from './lib/commands/services/orderlists.js';
import { orders as ordersService } from './lib/commands/services/orders.js';
import { pagesDelivery as pagesDeliveryService } from './lib/commands/services/pages-delivery.js';
import { pagesEditor as pagesEditorService } from './lib/commands/services/pages-editor.js';
import { pagesCollaboration as pagesCollaborationService } from './lib/commands/services/pages-collaboration.js';
import { pages as pagesService } from './lib/commands/services/pages.js';
import { paymentsLedger as paymentsLedgerService } from './lib/commands/services/payments-ledger.js';
import { paymentsProviders as paymentsProvidersService } from './lib/commands/services/payments-providers.js';
import { paymentsMethods as paymentsMethodsService } from './lib/commands/services/payments-methods.js';
import { pipelinePipelines as pipelinePipelinesService } from './lib/commands/services/pipeline-pipelines.js';
import { pipelineForecast as pipelineForecastService } from './lib/commands/services/pipeline-forecast.js';
import { pipelineOpportunities as pipelineOpportunitiesService } from './lib/commands/services/pipeline-opportunities.js';
import { pipelineStages as pipelineStagesService } from './lib/commands/services/pipeline-stages.js';
import { pipelineVocabularies as pipelineVocabulariesService } from './lib/commands/services/pipeline-vocabularies.js';
import { pipelineVocabularyValues as pipelineVocabularyValuesService } from './lib/commands/services/pipeline-vocabulary-values.js';
import { prices as pricesService } from './lib/commands/services/prices.js';
import { procurement as procurementService } from './lib/commands/services/procurement.js';
import { products as productsService } from './lib/commands/services/products.js';
import { productsDataModel as productsDataModelService } from './lib/commands/services/products-data-model.js';
import { productsAssets as productsAssetsService } from './lib/commands/services/products-assets.js';
import { productsBadges as productsBadgesService } from './lib/commands/services/products-badges.js';
import { productsCategories as productsCategoriesService } from './lib/commands/services/products-categories.js';
import { productsManufacturers as productsManufacturersService } from './lib/commands/services/products-manufacturers.js';
import { productsReferences as productsReferencesService } from './lib/commands/services/products-references.js';
import { promotionsEvaluation as promotionsEvaluationService } from './lib/commands/services/promotions-evaluation.js';
import { promotionsVouchers as promotionsVouchersService } from './lib/commands/services/promotions-vouchers.js';
import { promotionsPromotions as promotionsPromotionsService } from './lib/commands/services/promotions-promotions.js';
import { promotionsRedemptions as promotionsRedemptionsService } from './lib/commands/services/promotions-redemptions.js';
import { punchout as punchoutService } from './lib/commands/services/punchout.js';
import { quotesPricing as quotesPricingService } from './lib/commands/services/quotes-pricing.js';
import { quotesRanges as quotesRangesService } from './lib/commands/services/quotes-ranges.js';
import { quotesQuotes as quotesQuotesService } from './lib/commands/services/quotes-quotes.js';
import { quotesAcceptance as quotesAcceptanceService } from './lib/commands/services/quotes-acceptance.js';
import { quotesTrail as quotesTrailService } from './lib/commands/services/quotes-trail.js';
import { quotesReleases as quotesReleasesService } from './lib/commands/services/quotes-releases.js';
import { reviewsAggregates as reviewsAggregatesService } from './lib/commands/services/reviews-aggregates.js';
import { reviewsPrivacy as reviewsPrivacyService } from './lib/commands/services/reviews-privacy.js';
import { reviewsJobs as reviewsJobsService } from './lib/commands/services/reviews-jobs.js';
import { reviewsProducts as reviewsProductsService } from './lib/commands/services/reviews-products.js';
import { reviewsRequests as reviewsRequestsService } from './lib/commands/services/reviews-requests.js';
import { reviewsReviews as reviewsReviewsService } from './lib/commands/services/reviews-reviews.js';
import { reviewsModeration as reviewsModerationService } from './lib/commands/services/reviews-moderation.js';
import { reviewsVocabularies as reviewsVocabulariesService } from './lib/commands/services/reviews-vocabularies.js';
import { salesRepsPortal as salesRepsPortalService } from './lib/commands/services/sales-reps-portal.js';
import { salesRepsCoverage as salesRepsCoverageService } from './lib/commands/services/sales-reps-coverage.js';
import { salesRepsSignIn as salesRepsSignInService } from './lib/commands/services/sales-reps-sign-in.js';
import { salesRepsActingFor as salesRepsActingForService } from './lib/commands/services/sales-reps-acting-for.js';
import { salesRepsRights as salesRepsRightsService } from './lib/commands/services/sales-reps-rights.js';
import { salesRepsRoster as salesRepsRosterService } from './lib/commands/services/sales-reps-roster.js';
import { search as searchService } from './lib/commands/services/search.js';
import { settings as settingsService } from './lib/commands/services/settings.js';
import { shippingCarriers as shippingCarriersService } from './lib/commands/services/shipping-carriers.js';
import { shippingMethods as shippingMethodsService } from './lib/commands/services/shipping-methods.js';
import { shippingValueLists as shippingValueListsService } from './lib/commands/services/shipping-value-lists.js';
import { signals as signalsService } from './lib/commands/services/signals.js';
import { sites as sitesService } from './lib/commands/services/sites.js';
import { storage as storageService } from './lib/commands/services/storage.js';
import { tagManagerContainer as tagManagerContainerService } from './lib/commands/services/tag-manager-container.js';
import { tagManagerDelivery as tagManagerDeliveryService } from './lib/commands/services/tag-manager-delivery.js';
import { tagManagerTags as tagManagerTagsService } from './lib/commands/services/tag-manager-tags.js';
import { visitsActivities as visitsActivitiesService } from './lib/commands/services/visits-activities.js';
import { visitsMy as visitsMyService } from './lib/commands/services/visits-my.js';
import { visitsAppointments as visitsAppointmentsService } from './lib/commands/services/visits-appointments.js';
import { visitsCalendar as visitsCalendarService } from './lib/commands/services/visits-calendar.js';
import { visitsTemplates as visitsTemplatesService } from './lib/commands/services/visits-templates.js';
import { visitsOffline as visitsOfflineService } from './lib/commands/services/visits-offline.js';
import { visitsRecording as visitsRecordingService } from './lib/commands/services/visits-recording.js';
import { visitsReports as visitsReportsService } from './lib/commands/services/visits-reports.js';
import { visitsTasks as visitsTasksService } from './lib/commands/services/visits-tasks.js';
import { visitsTeam as visitsTeamService } from './lib/commands/services/visits-team.js';
import { visitsVisits as visitsVisitsService } from './lib/commands/services/visits-visits.js';
import { visitsVoice as visitsVoiceService } from './lib/commands/services/visits-voice.js';
import { about } from './lib/commands/about.js';
import { create } from "./lib/commands/create.js";
import { deploy, preview, release } from "./lib/commands/deploy.js";
import { cube } from "./lib/commands/cube.js";
import { skills } from './lib/commands/skills.js';
// Side-effect import: attaches DX-22 alias shapes onto the generated apps Command.
import './lib/commands/apps-aliases.js';
const { version } = packageJson;
inquirer.registerPrompt('search-list', inquirerSearchList);

/**
 * Check for updates and show version information
 */
async function checkVersion(): Promise<void> {
    process.stdout.write(chalk.bold(`revenexx version ${version}`) + '\n');

    try {
        const latestVersion = await getLatestVersion();
        const comparison = compareVersions(version, latestVersion);

        if (comparison > 0) {
            // Current version is older than latest
            process.stdout.write(
                `\n${chalk.yellow('!')} A newer version is available: ${chalk.bold(latestVersion)}` + '\n'
            );
            process.stdout.write(
                chalk.dim(
                    `  Tip: Run 'revenexx update' to update to the latest version.`
                ) + '\n'
            );
        } else if (comparison === 0) {
            process.stdout.write(`\n${chalk.green('✓')} You are running the latest version.` + '\n');
        } else {
            // Current version is newer than latest (pre-release/dev)
            process.stdout.write(`\n${chalk.cyan('ℹ')} You are running a pre-release or development version.` + '\n');
        }
    } catch (_error) {
        // Silently fail version check, just show current version
        process.stdout.write(chalk.gray('\n(Unable to check for updates)') + '\n');
    }
}

// Intercept version flag before Commander.js processes it
if (process.argv.includes('-v') || process.argv.includes('--version')) {
    void (async () => {
        await checkVersion();
        process.exit(0);
    })();
} else {
    // Persistent reminder while TLS verification is globally disabled. Written
    // to stderr on every run so it can't be forgotten, and so it never
    // corrupts machine-readable stdout (`--json`). Turn it back on with
    // `revenexx client --self-signed false`.
    if (globalConfig.getSelfSigned()) {
        process.stderr.write(
            chalk.yellow('! TLS certificate verification is DISABLED (self-signed mode is active). ') +
            chalk.dim(`Requests are vulnerable to interception — re-enable it with 'revenexx client --self-signed false'.`) +
            '\n'
        );
    }

    // Show progress feedback for API waits (stderr, TTY-only; see spinner.ts).
    enableRequestSpinner();

    program
        // Pin the program name: commander otherwise derives it from argv[1],
        // which in the compiled single-file binary is the *build-time* path, so
        // a Homebrew install (or a binary downloaded from a release) printed
        // "Usage: revenexx-darwin-arm64 …" instead of the real command.
        .name('revenexx')
        .description(commandDescriptions['main'])
        .configureHelp({
            helpWidth: process.stdout.columns || 80,
            sortSubcommands: true,
        })
        .helpOption('-h, --help', 'Display help for command')
        .version(version, '-v, --version', 'Output the version number')
        .option('-V, --verbose', 'Show complete error log')
        .option('-o, --output <format>', 'Output format: table (default), json, jsonl, csv, yaml, or markdown (md).', parseOutputFormat)
        .option('-j, --json', 'Output in JSON format (alias for --output json).')
        .option('--jsonl', 'Output as NDJSON / JSON Lines, one record per line (alias for --output jsonl).')
        .option('--csv', 'Output in CSV format (alias for --output csv).')
        .option('--yaml', 'Output in YAML format (alias for --output yaml).')
        .option('--markdown', 'Output as a Markdown table (alias for --output markdown).')
        .option('--md', 'Output as a Markdown table (alias for --output markdown).')
        .option('--fields <fields>', 'Comma-separated list of fields/columns to keep in the output.', parseFields)
        .option('-q, --quiet', 'Suppress the tenant/endpoint context banner and human output; on failure emit a machine-readable error to stderr with a meaningful exit code.')
        .option('--data <data>', 'Request body for create/update commands: inline JSON, @file.json, or - to read stdin.')
        .hook('preAction', migrate)
        .hook('preAction', renderContextBanner)
        .option('-f,--force', 'Flag to confirm all warnings')
        .option('--report', 'Enable reporting in case of CLI errors')
        .option('--endpoint [endpoint]', 'Revenexx API URL (overrides REVENEXX_API_URL / config). Use to target staging or self-hosted instances.')
        .option('--token [token]', 'Gateway API key (overrides REVENEXX_API_KEY / config) for this command.')
        .option('--tenant [tenant]', 'Tenant slug (overrides REVENEXX_TENANT / config) for this command.')
        // Named --request-timeout, not --timeout: commander lets program options
        // appear after the subcommand, so a program-level --timeout swallowed
        // every subcommand's own --timeout (deploy's build wait in seconds, the
        // API's function/request timeout fields) and applied the value as the
        // HTTP timeout in milliseconds (DX-229, DX-234).
        .option('--request-timeout <ms>', 'Per-request HTTP timeout in milliseconds (default 30000).', parseInteger)
        .option('--no-retry', 'Disable automatic retries for transient failures (network errors, 429/503, 5xx).')
        .option('--debug', 'Log HTTP requests (method, path, status, duration, request-id) to stderr, fully redacted.')
        .on('option:output', function () {
            cliConfig.output = this.opts().output;
            // Only the human "table" renderer is TTY chrome; machine formats
            // must never interleave a spinner into piped stdout.
            cliConfig.json = cliConfig.output === 'json';
            if (cliConfig.output !== 'table') {
                disableRequestSpinner();
            }
        })
        .on('option:json', () => {
            cliConfig.output = 'json';
            cliConfig.json = true;
            disableRequestSpinner();
        })
        .on('option:jsonl', () => {
            cliConfig.output = 'jsonl';
            disableRequestSpinner();
        })
        .on('option:csv', () => {
            cliConfig.output = 'csv';
            disableRequestSpinner();
        })
        .on('option:yaml', () => {
            cliConfig.output = 'yaml';
            disableRequestSpinner();
        })
        .on('option:markdown', () => {
            cliConfig.output = 'markdown';
            disableRequestSpinner();
        })
        .on('option:md', () => {
            cliConfig.output = 'markdown';
            disableRequestSpinner();
        })
        .on('option:fields', function () {
            cliConfig.fields = this.opts().fields as string[];
        })
        .on('option:quiet', () => {
            cliConfig.quiet = true;
            disableRequestSpinner();
        })
        .on('option:data', function () {
            cliConfig.data = this.opts().data as string;
        })
        .on('option:verbose', () => {
            cliConfig.verbose = true;
        })
        .on('option:request-timeout', function () {
            cliConfig.timeout = this.opts().requestTimeout as number;
        })
        .on('option:no-retry', () => {
            cliConfig.retry = false;
        })
        .on('option:debug', () => {
            cliConfig.debug = true;
        })
        .on('option:report', function () {
            cliConfig.report = true;
            cliConfig.reportData = { data: this };
        })
        .on('option:force', () => {
            cliConfig.force = true;
        })
        .on('option:endpoint', function () {
            cliConfig.endpoint = this.opts().endpoint as string;
        })
        .on('option:token', function () {
            cliConfig.token = this.opts().token as string;
        })
        .on('option:tenant', function () {
            cliConfig.tenant = this.opts().tenant as string;
        })
        .showSuggestionAfterError()
        .addCommand(whoami)
        .addCommand(register)
        .addCommand(login)
        .addCommand(types)
        .addCommand(update)
        .addCommand(generate)
        .addCommand(logout)
        .addCommand(tenants)
        .addCommand(alias)
        .addCommand(status)
        .addCommand(repl)
        .addCommand(tui)
        .addCommand(watch)
        .addCommand(healthService)
        .addCommand(adsAccountsService)
        .addCommand(adsSpendService)
        .addCommand(adsSyncsService)
        .addCommand(adsLinksService)
        .addCommand(adsRulesService)
        .addCommand(adsPlatformsService)
        .addCommand(adsConversionsService)
        .addCommand(adsFeedsService)
        .addCommand(adsJobsService)
        .addCommand(adsVocabulariesService)
        .addCommand(appsService)
        .addCommand(audiencesAudiencesService)
        .addCommand(audiencesMembersService)
        .addCommand(audiencesRulesService)
        .addCommand(auditService)
        .addCommand(authService)
        .addCommand(avatarsService)
        .addCommand(campaignsAssetsService)
        .addCommand(campaignsTasksService)
        .addCommand(campaignsAttributionService)
        .addCommand(campaignsBudgetsService)
        .addCommand(campaignsCalendarService)
        .addCommand(campaignsCampaignsService)
        .addCommand(campaignsSpendService)
        .addCommand(campaignsTouchesService)
        .addCommand(campaignsVocabulariesService)
        .addCommand(cartsService)
        .addCommand(cartsIoService)
        .addCommand(cartsItemsService)
        .addCommand(channelsService)
        .addCommand(classificationsCustomClassesService)
        .addCommand(classificationsCustomFeaturesService)
        .addCommand(classificationsDeliveryService)
        .addCommand(classificationsStandardsService)
        .addCommand(classificationsHiddenService)
        .addCommand(classificationsLabelOverridesService)
        .addCommand(classificationsMappingsService)
        .addCommand(classificationsReleasesService)
        .addCommand(classificationsSystemsService)
        .addCommand(classificationsUsedValuesService)
        .addCommand(companyService)
        .addCommand(connectService)
        .addCommand(consentManagerPolicyService)
        .addCommand(consentManagerRegistryService)
        .addCommand(consentManagerDeliveryService)
        .addCommand(consentManagerRecordsService)
        .addCommand(costCentersService)
        .addCommand(cubesService)
        .addCommand(customersOrganizationsService)
        .addCommand(customersValueListsService)
        .addCommand(customersService)
        .addCommand(customersLeadsService)
        .addCommand(customersContactsService)
        .addCommand(customersFollowUpsService)
        .addCommand(customersRolesService)
        .addCommand(customersSegmentsService)
        .addCommand(documentsCatalogsService)
        .addCommand(documentsRegisterService)
        .addCommand(documentsKindsService)
        .addCommand(documentsMaterialsService)
        .addCommand(eventsService)
        .addCommand(formsService)
        .addCommand(helpAnchorsService)
        .addCommand(helpArticlesService)
        .addCommand(helpChecklistsService)
        .addCommand(helpOnboardingService)
        .addCommand(helpContentService)
        .addCommand(helpMyService)
        .addCommand(helpToursService)
        .addCommand(integrationsService)
        .addCommand(inventoriesStockService)
        .addCommand(inventoriesReservationsService)
        .addCommand(inventoriesLocationsService)
        .addCommand(ioService)
        .addCommand(journeysTimelineService)
        .addCommand(journeysEnrollmentsService)
        .addCommand(journeysJourneysService)
        .addCommand(journeysStatsService)
        .addCommand(journeysStepsService)
        .addCommand(journeysJobsService)
        .addCommand(journeysWatchesService)
        .addCommand(journeysTemplatesService)
        .addCommand(journeysVersionsService)
        .addCommand(journeysVocabulariesService)
        .addCommand(linksService)
        .addCommand(localeService)
        .addCommand(loyaltyBonusService)
        .addCommand(loyaltyMembershipsService)
        .addCommand(loyaltyPointsService)
        .addCommand(loyaltyProgramsService)
        .addCommand(loyaltyJobsService)
        .addCommand(loyaltyReferralsService)
        .addCommand(loyaltyRewardsService)
        .addCommand(loyaltyTiersService)
        .addCommand(loyaltyVocabulariesService)
        .addCommand(mailingsBlocksService)
        .addCommand(mailingsAnalysisService)
        .addCommand(mailingsHealthService)
        .addCommand(mailingsMailingsService)
        .addCommand(mailingsRecipientsService)
        .addCommand(mailingsSendService)
        .addCommand(mailingsTemplatesService)
        .addCommand(mailingsVariantsService)
        .addCommand(mailingsVocabulariesService)
        .addCommand(marketingConsentsSubscriptionsService)
        .addCommand(marketingConsentsEvidenceService)
        .addCommand(marketingConsentsTypesService)
        .addCommand(marketplaceService)
        .addCommand(marketsService)
        .addCommand(messagingService)
        .addCommand(newsAnnouncementsService)
        .addCommand(newsAudiencesService)
        .addCommand(newsMessagesService)
        .addCommand(newsFeedService)
        .addCommand(newsPreferencesService)
        .addCommand(orderlistsService)
        .addCommand(ordersService)
        .addCommand(pagesDeliveryService)
        .addCommand(pagesEditorService)
        .addCommand(pagesCollaborationService)
        .addCommand(pagesService)
        .addCommand(paymentsLedgerService)
        .addCommand(paymentsProvidersService)
        .addCommand(paymentsMethodsService)
        .addCommand(pipelinePipelinesService)
        .addCommand(pipelineForecastService)
        .addCommand(pipelineOpportunitiesService)
        .addCommand(pipelineStagesService)
        .addCommand(pipelineVocabulariesService)
        .addCommand(pipelineVocabularyValuesService)
        .addCommand(pricesService)
        .addCommand(procurementService)
        .addCommand(productsService)
        .addCommand(productsDataModelService)
        .addCommand(productsAssetsService)
        .addCommand(productsBadgesService)
        .addCommand(productsCategoriesService)
        .addCommand(productsManufacturersService)
        .addCommand(productsReferencesService)
        .addCommand(promotionsEvaluationService)
        .addCommand(promotionsVouchersService)
        .addCommand(promotionsPromotionsService)
        .addCommand(promotionsRedemptionsService)
        .addCommand(punchoutService)
        .addCommand(quotesPricingService)
        .addCommand(quotesRangesService)
        .addCommand(quotesQuotesService)
        .addCommand(quotesAcceptanceService)
        .addCommand(quotesTrailService)
        .addCommand(quotesReleasesService)
        .addCommand(reviewsAggregatesService)
        .addCommand(reviewsPrivacyService)
        .addCommand(reviewsJobsService)
        .addCommand(reviewsProductsService)
        .addCommand(reviewsRequestsService)
        .addCommand(reviewsReviewsService)
        .addCommand(reviewsModerationService)
        .addCommand(reviewsVocabulariesService)
        .addCommand(salesRepsPortalService)
        .addCommand(salesRepsCoverageService)
        .addCommand(salesRepsSignInService)
        .addCommand(salesRepsActingForService)
        .addCommand(salesRepsRightsService)
        .addCommand(salesRepsRosterService)
        .addCommand(searchService)
        .addCommand(settingsService)
        .addCommand(shippingCarriersService)
        .addCommand(shippingMethodsService)
        .addCommand(shippingValueListsService)
        .addCommand(signalsService)
        .addCommand(sitesService)
        .addCommand(storageService)
        .addCommand(tagManagerContainerService)
        .addCommand(tagManagerDeliveryService)
        .addCommand(tagManagerTagsService)
        .addCommand(visitsActivitiesService)
        .addCommand(visitsMyService)
        .addCommand(visitsAppointmentsService)
        .addCommand(visitsCalendarService)
        .addCommand(visitsTemplatesService)
        .addCommand(visitsOfflineService)
        .addCommand(visitsRecordingService)
        .addCommand(visitsReportsService)
        .addCommand(visitsTasksService)
        .addCommand(visitsTeamService)
        .addCommand(visitsVisitsService)
        .addCommand(visitsVoiceService)
        .addCommand(about)
        .addCommand(create)
        .addCommand(deploy)
        .addCommand(preview)
        .addCommand(release)
        .addCommand(cube)
        .addCommand(skills)
        .addCommand(client);

    // A group only hand-written commands attach to (`apps generate` when the
    // spec has no apps service) is registered here, after the spec's own.
    for (const group of commandGroups()) {
        if (!program.commands.includes(group)) {
            if (!group.description()) {
                group.description(`Manage ${group.name()} resources.`);
            }
            program.addCommand(group);
        }
    }

    // Route the root parser's own exits (bad global flags, unknown commands,
    // top-level --help) through our catch so usage errors surface exit code 2
    // while help stays 0. Scoped to the root: subcommands keep Commander's
    // default exit so the promptForMissing / interactive paths are untouched.
    program.exitOverride();

    // Default landing mode (DX-140) + guided mode (DX-98): on a TTY, a bare
    // `revenexx` launches the full-screen TUI (opt out with REVENEXX_NO_TUI /
    // defaultMode), and a partial invocation resolves to a real command via a
    // searchable picker — both before commander parses. In non-TTY / --json /
    // help contexts this returns process.argv untouched.
    void (async () => {
        try {
            program.parse(await resolveCommandArgv(program, resolveAliases(program, process.argv)));
        } finally {
            process.stdout.columns = oldWidth;
        }
    })().catch((error: unknown) => {
        // Commander throws a CommanderError (code `commander.*`) for parse
        // failures and --help under exitOverride. Help/version already printed
        // and carry exitCode 0; any other Commander error is a usage problem → 2.
        const commanderError = error as { code?: string; exitCode?: number };
        if (
            typeof commanderError?.code === 'string' &&
            commanderError.code.startsWith('commander.')
        ) {
            process.exit(commanderError.exitCode === 0 ? 0 : 2);
        }
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`${message}\n`);
        process.exit(1);
    });
}
