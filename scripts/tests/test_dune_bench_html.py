import importlib.util
from html.parser import HTMLParser
from pathlib import Path
import unittest


SCRIPTS = Path(__file__).parents[1]


def module(name, filename):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / filename)
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


html = module('bench_html', 'dune_bench_html.py')
builder = module('bench_builder_html', 'build-dune-bench.py')


class Visible(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.content = []
        self.feed(source)

    def handle_starttag(self, tag, attributes):
        self.tags.append(tag)

    def handle_data(self, value):
        self.content.append(value)


class StaticHTMLTests(unittest.TestCase):
    def test_turn_report_cannot_inject_markup(self):
        report = '</pre><script>alert(1)</script><pre>Use the offered refinery.'
        rendered = html.rewrite('<pre id="report"></pre>', {'report': html.text(report)}, {})
        visible = Visible(rendered)
        self.assertNotIn('script', visible.tags)
        self.assertEqual(''.join(visible.content), report)

    def test_time_limits_show_as_draws(self):
        self.assertEqual(html.wld(dict(wins=3, losses=4, time_limits=1)), '3 / 4 / 1')
        self.assertEqual(html.wld(dict(wins=3, losses=4, draws=1, time_limits=2)), '3 / 4 / 3')

    def test_nested_content_and_visibility_update_together(self):
        source = '<div id="example" hidden><div><pre id="report"></pre></div></div>'
        rendered = html.rewrite(source, {'report': html.text('Build here: <12, 18>')}, {'example': True})
        self.assertNotIn('hidden', html.Elements(rendered).elements['example'][3])
        self.assertEqual(''.join(Visible(rendered).content), 'Build here: <12, 18>')

    def test_metadata_refresh_preserves_published_provenance(self):
        model = {'harness': {'repository': 'https://example.test/strategy',
                             'configuration': {'prompt_sha256': 'a' * 64}},
                 'suite': {'manifest_sha256': 'b' * 64},
                 'self_reported': False, 'verification': 'run_by_us'}
        data = {'models': [model], 'yardstick': {}}
        builder.label_reference_runs(data)
        self.assertEqual(model['harness']['repository'], 'https://example.test/strategy')
        self.assertEqual(model['harness']['configuration']['prompt_sha256'], 'a' * 64)
        self.assertEqual(model['suite']['manifest_sha256'], 'b' * 64)
        self.assertTrue(model['self_reported'])
        self.assertEqual(model['verification'], 'self_reported')

    def test_survival_series_section_renders_ranked_models_and_yardstick(self):
        import json
        snapshot = json.loads((SCRIPTS.parent / 'website/data/dune-bench.json').read_text())
        values, visible = html.board(snapshot)
        self.assertTrue(visible['all-against-atreides'])
        self.assertIn('All against Atreides', values['bench-aaa-caption'])
        group = next(item for item in snapshot['public_suite']['groups'] if item.get('scoring') == 'survival_series')
        ranked = [model for model in group['models'] if model['rank'] is not None]
        for model in ranked:
            self.assertIn(html.text(html.model_name(model)), values['bench-aaa-models'])
        if not ranked:
            self.assertIn('No model has played this tier yet.', values['bench-aaa-models'])
        self.assertIn('QuantBot', values['bench-aaa-yardstick'])
        self.assertIn('1-shot benchmark', values['bench-aaa-yardstick'])


if __name__ == '__main__':
    unittest.main()
