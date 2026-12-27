import * as assert from 'assert';
import { filesBelow } from '../../shared/fs/template-walk';
import { IFileSystem, JFileType } from '../../shared/model/index';
import { isInside, matchPathTemplate, matchTemplateInput, pathKey } from '../../shared/paths';

const ENTRIES = '${base}/${year}/${month}/${day}.${ext}';

/** The drive letter of a Windows path is matched in any case (#327). */
suite('Windows drive letters', () => {

    test('a base with C: (from ${homeDir}) matches the fsPath with c: (from VS Code)', () => {
        assert.deepStrictEqual(
            matchPathTemplate('c:\\Users\\t\\Journal\\2026\\11\\06.md', ENTRIES, 'C:\\Users\\t\\Journal', 'md'),
            { year: 2026, month: 11, day: 6 });
    });

    test('a base with c: matches an fsPath with C:', () => {
        assert.ok(matchPathTemplate('C:\\Users\\t\\Journal\\2026\\11\\06.md', ENTRIES, 'c:\\Users\\t\\Journal', 'md'));
    });

    test('forward slashes and a leading slash before the drive letter', () => {
        assert.ok(matchPathTemplate('/c:/Users/t/Journal/2026/11/06.md', ENTRIES, '/C:/Users/t/Journal', 'md'));
    });

    test('a template with an absolute path instead of ${base}', () => {
        assert.ok(matchPathTemplate('c:\\Journal\\2026\\11\\06.md', 'C:/Journal/${year}/${month}/${day}.${ext}', '', 'md'));
    });

    test('the title of a note', () => {
        assert.strictEqual(
            matchTemplateInput('c:\\Users\\t\\Journal\\2026\\11\\06\\Kickoff.md', '${base}/${year}/${month}/${day}/${input}.${ext}', 'C:\\Users\\t\\Journal', 'md'),
            'Kickoff');
    });

    test('only the drive letter: the rest of the path is matched case-sensitively', () => {
        assert.strictEqual(matchPathTemplate('c:\\users\\t\\journal\\2026\\11\\06.md', ENTRIES, 'C:\\Users\\t\\Journal', 'md'), undefined);
    });

    test('a different drive does not match', () => {
        assert.strictEqual(matchPathTemplate('d:\\Users\\t\\Journal\\2026\\11\\06.md', ENTRIES, 'C:\\Users\\t\\Journal', 'md'), undefined);
    });
});

/** Path containment ignores drive-letter case and trailing separators (#340). */
suite('pathKey and isInside', () => {

    test('pathKey lowercases drive letters, uses forward slashes and strips trailing separators', () => {
        assert.strictEqual(pathKey('C:\\Users\\u\\Journal\\'), 'c:/Users/u/Journal');
        assert.strictEqual(pathKey('C:\\Users\\u\\Journal\\\\'), 'c:/Users/u/Journal');
        assert.strictEqual(pathKey('c:/Users/u/Journal/'), 'c:/Users/u/Journal');
        assert.strictEqual(pathKey('C:\\'), 'c:/');
        assert.strictEqual(pathKey('/'), '/');
        assert.strictEqual(pathKey('/home/u/journal/'), '/home/u/journal');
        assert.strictEqual(pathKey('\\\\server\\share\\Journal\\'), '//server/share/Journal');
        assert.strictEqual(pathKey(''), '');
    });

    test('isInside matches across drive-letter case and trailing separators', () => {
        assert.strictEqual(isInside('c:\\Users\\u\\Journal\\2026\\11\\15.md', 'C:\\Users\\u\\Journal'), true);
        assert.strictEqual(isInside('c:\\Users\\u\\Journal\\2026\\11\\15.md', 'C:\\Users\\u\\Journal\\'), true);
        assert.strictEqual(isInside('c:\\Users\\u\\Journal\\2026\\11\\15.md', 'C:\\Users\\u\\Journal\\\\'), true);
        assert.strictEqual(isInside('C:\\Users\\u\\Journal\\2026\\11\\15.md', 'c:\\Users\\u\\Journal/'), true);
        assert.strictEqual(isInside('c:\\Journal\\note.md', 'C:\\'), true);
        assert.strictEqual(isInside('/home/u/journal/2026/11/15.md', '/home/u/journal/'), true);
    });

    test('isInside rejects sibling prefixes, equal paths, different drives, empty folders and mismatched path case', () => {
        assert.strictEqual(isInside('c:\\Users\\u\\Journal2\\2026\\11\\15.md', 'C:\\Users\\u\\Journal'), false);
        assert.strictEqual(isInside('c:\\Users\\u\\Journal', 'C:\\Users\\u\\Journal'), false);
        assert.strictEqual(isInside('c:\\Users\\u\\Journal\\', 'C:\\Users\\u\\Journal'), false);
        assert.strictEqual(isInside('d:\\Users\\u\\Journal\\2026\\11\\15.md', 'C:\\Users\\u\\Journal'), false);
        assert.strictEqual(isInside('c:\\users\\u\\Journal\\2026\\11\\15.md', 'C:\\Users\\u\\Journal'), false);
        assert.strictEqual(isInside('c:\\Users\\u\\Journal\\2026\\11\\15.md', ''), false);
        assert.strictEqual(isInside('', 'C:\\Users\\u\\Journal'), false);
    });

    test('filesBelow deduplicates folders that differ only in drive-letter case or trailing separator', async () => {
        const readCalls: string[] = [];
        const fs: Pick<IFileSystem, 'readDirectory'> = {
            async readDirectory(dir: string) {
                readCalls.push(dir);
                if (pathKey(dir) === 'c:/Users/u/Journal') {
                    return [['2026', JFileType.Directory]];
                }
                if (pathKey(dir) === 'c:/Users/u/Journal/2026') {
                    return [['note.md', JFileType.File]];
                }
                return [];
            },
        };
        const files = await filesBelow(
            fs as IFileSystem,
            ['C:\\Users\\u\\Journal\\', 'c:\\Users\\u\\Journal\\2026', 'c:\\Users\\u\\Journal'],
            ['md'],
        );
        assert.strictEqual(files.length, 1);
        assert.strictEqual(pathKey(files[0]), 'c:/Users/u/Journal/2026/note.md');
        assert.strictEqual(readCalls.length, 2);
    });
});
