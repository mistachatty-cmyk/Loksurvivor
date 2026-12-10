# Lok Chat — shared safety boundary (0.56)

The authored offline conversation engine is a player-facing feature. It is not an administrator, account assistant, or unrestricted tool runner.

- Pass only approved gameplay context using publicChatContext. Its explicit projection removes unexpected fields, including nested person/run metadata. Never place credentials or private facts inside allowed strings, including extra cards.
- Cross-game knowledge is reviewed public catalog text. Do not fetch unpublished games, private player data, developer notes or internal endpoints through chat.
- Chat command handlers use explicit authored commands; local developer controls remain separate in Settings. Hidden toys return authored text, never permissions, inventory, currency or executable code.
- Offer buttons are revalidated against current host policy and known choice IDs. This is a client-side consistency guard, not server authorization.
- Clearing history invalidates pending runtime replies. Disabling chat suppresses pending replies.

## New-game integration checklist

Use the shared package, supply a game-specific cast and reviewed knowledge catalog, and keep host actions narrowly defined. Default to public-only knowledge and no external capabilities. Test disabled features, stale offers, cleared history, unknown commands and unexpected context fields.

If a game later adds authenticated services, the server must independently verify the session, enforce per-resource authorization and deny unapproved actions. Do not trust a client-supplied player ID, chat transcript, feature flag or context projection as authorization. Keep developer/admin routes separate; review every new capability and its denial cases before enabling it. No such new service is added in this patch.
