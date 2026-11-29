import {
  extractGoogleDriveFileId,
  mapSheetRecordToBlogPost,
  parseSafeBlogBlocks,
  resolveBlogImageCandidates
} from './blog-content.utils';

describe('blog-content.utils', () => {
  it('extracts Google Drive file IDs from sharing and uc URLs', () => {
    expect(
      extractGoogleDriveFileId('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing')
    ).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz');
    expect(
      extractGoogleDriveFileId('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz')
    ).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz');
    expect(
      extractGoogleDriveFileId('https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOpQrStUvWxYz')
    ).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz');
  });

  it('resolves Drive URLs to display candidates and rejects unsafe protocols', () => {
    const drive = resolveBlogImageCandidates(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=drive_link'
    );
    expect(drive.isGoogleDrive).toBe(true);
    expect(drive.candidates[0]).toContain('drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWxYz');
    expect(drive.candidates.length).toBe(3);

    expect(resolveBlogImageCandidates('javascript:alert(1)').candidates).toEqual([]);
    expect(resolveBlogImageCandidates('http://insecure.example/img.png').candidates).toEqual([]);
    expect(resolveBlogImageCandidates('https://cdn.example.com/cover.webp').candidates).toEqual([
      'https://cdn.example.com/cover.webp'
    ]);
  });

  it('parses markdown headings, lists, and paragraphs safely without HTML execution', () => {
    const blocks = parseSafeBlogBlocks(
      '## Strategy First\n\nBuild **clear** offers.\n\n- Audience\n- Offer\n\n<script>alert(1)</script>'
    );
    expect(blocks.length).toBe(4);
    expect(blocks[0].type).toBe('heading');
    expect(blocks[1].type).toBe('paragraph');
    expect(blocks[1].tokens?.some(t => t.style === 'bold' && t.text === 'clear')).toBe(true);
    expect(blocks[2].type).toBe('list');
    expect(blocks[2].items?.length).toBe(2);
    expect(blocks[3].type).toBe('paragraph');
    expect(blocks[3].tokens?.[0].text).toBe('<script>alert(1)</script>');
  });

  it('promotes standalone plain-text section titles to headings when followed by body text', () => {
    const blocks = parseSafeBlogBlocks(
      'Why a company website still matters in 2026\n\nA customer hears about your business through a referral.\n\nFinal takeaway sentence.'
    );
    expect(blocks[0].type).toBe('heading');
    expect(blocks[0].level).toBe(3);
    expect(blocks[1].type).toBe('paragraph');
    expect(blocks[2].type).toBe('paragraph');
  });

  it('maps Sheet columns case-insensitively and ignores Draft rows', () => {
    expect(
      mapSheetRecordToBlogPost(
        { Title: 'Hidden Draft', Status: 'Draft' },
        0
      )
    ).toBeNull();

    const mapped = mapSheetRecordToBlogPost(
      {
        ID: '10',
        Slug: 'meta-ads-2026',
        Title: 'Meta Ads Guide',
        Excerpt: 'Short summary',
        Content: 'Body text',
        Category: 'Marketing',
        ImageURL: 'https://cdn.example.com/a.jpg',
        ImageAlt: 'Cover alt',
        Author: 'Vrund',
        PublishedAt: '2026-11-29',
        Status: ' published ',
        Featured: 'TRUE',
        SEODescription: 'SEO text'
      },
      0
    );

    expect(mapped).not.toBeNull();
    expect(mapped?.slug).toBe('meta-ads-2026');
    expect(mapped?.featured).toBe(true);
    expect(mapped?.status).toBe('Published');
  });
});

