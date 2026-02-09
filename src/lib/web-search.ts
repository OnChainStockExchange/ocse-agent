import * as cheerio from 'cheerio';

export interface SearchResult {
    title: string;
    url: string;
    description: string;
}

export async function webSearch(query: string): Promise<string> {
    const apiKey = process.env.BRAVE_API_KEY;
    console.log('[API] Brave Key Exists:', !!apiKey);
    if (!apiKey) {
        console.warn('Missing BRAVE_API_KEY, skipping search');
        return "[]";
    }

    // Rate Limit Protection (1 req/sec)
    // We simply wait 1.1s before every request to be safe
    // Since this runs serially in the loop, this prevents burst.
    await new Promise(resolve => setTimeout(resolve, 1100));

    const url = new URL('https://api.search.brave.com/res/v1/web/search');
    url.searchParams.set('q', query);
    url.searchParams.set('count', '5');

    console.log(`[API] Searching Brave: ${query}`);
    try {
        const res = await fetch(url.toString(), {
            headers: {
                'Accept': 'application/json',
                'X-Subscription-Token': apiKey
            }
        });

        if (!res.ok) {
            if (res.status === 429) {
                console.warn('[API] Brave Rate Limit Hit. Waiting longer...');
                await new Promise(resolve => setTimeout(resolve, 2000));
                // Retry once? No, just throw for now or return empty
                return "[]";
            }
            const errText = await res.text();
            console.error(`[API] Brave Error ${res.status}: ${errText}`);
            return "[]"; // Fail gracefully instead of crashing
        }

        const data = await res.json();
        console.log(`[API] Brave Results: ${data.web?.results?.length}`);

        const results = data.web?.results || [];
        return JSON.stringify(results.map((r: any) => ({
            title: r.title,
            url: r.url,
            description: r.description
        })));
    } catch (error) {
        console.error('[API] Search request failed:', error);
        return "[]";
    }
}

export async function webFetch(url: string): Promise<string> {
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Fetch Error: ${res.statusText}`);
        const html = await res.text();
        const $ = cheerio.load(html);

        // Remove scripts and styles
        $('script, style, nav, footer, iframe').remove();

        // Get text
        let text = $('body').text();
        // Clean up whitespace
        text = text.replace(/\s+/g, ' ').trim().slice(0, 10000); // Limit context
        return text;
    } catch (error: any) {
        console.error(`[API] Fetch failed for ${url}:`, error);
        return `Error fetching content: ${error.message}`;
    }
}
