"""Load the CloudFormation template for tests, keeping intrinsic functions as
plain dictionaries such as {"Fn::Sub": "..."}."""

import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEMPLATE_PATH = ROOT / "infra/bootstrap/bootstrap.yaml"


class _Loader(yaml.SafeLoader):
    pass


def _intrinsic(loader, suffix, node):
    if isinstance(node, yaml.ScalarNode):
        value = loader.construct_scalar(node)
    elif isinstance(node, yaml.SequenceNode):
        value = loader.construct_sequence(node, deep=True)
    else:
        value = loader.construct_mapping(node, deep=True)
    return {"Ref" if suffix == "Ref" else f"Fn::{suffix}": value}


_Loader.add_multi_constructor("!", _intrinsic)


def load_template():
    return yaml.load(TEMPLATE_PATH.read_text(encoding="utf-8"), Loader=_Loader)


def as_list(value):
    return value if isinstance(value, list) else [value]


def statements(role):
    for policy in role["Properties"]["Policies"]:
        yield from policy["PolicyDocument"]["Statement"]


def actions(role):
    return {a for s in statements(role) for a in as_list(s["Action"])}
