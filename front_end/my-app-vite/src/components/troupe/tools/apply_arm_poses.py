"""Apply the approved resting arm paths to the normalized troupe rig."""

import json
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POSES = json.loads((ROOT / 'arm_poses.json').read_text())


def point(origin, delta):
    return [round(origin[0] + delta[0], 2), round(origin[1] + delta[1], 2)]


def path_point(position):
    return f'{position[0]:.2f},{position[1]:.2f}'


def set_arm_pose(arm, spec):
    origin = arm['pivot']
    hand = point(origin, spec['hand'])
    arm['hand'] = hand
    if spec['kind'] == 'keep':
        return
    start = f'M {path_point(origin)}'
    if spec['kind'] == 'straight':
        path = f'{start} L {path_point(hand)}'
        direction = spec['hand']
    elif spec['kind'] == 's_curve':
        via1 = point(origin, spec['via1'])
        via2 = point(origin, spec['via2'])
        path = f'{start} C {path_point(via1)} {path_point(via2)} {path_point(hand)}'
        direction = [round(hand[0] - via2[0], 2), round(hand[1] - via2[1], 2)]
    else:
        via = point(origin, spec['via'])
        if spec['kind'] == 'curve':
            path = f'{start} Q {path_point(via)} {path_point(hand)}'
        elif spec['kind'] == 'bent':
            path = f'{start} L {path_point(via)} L {path_point(hand)}'
        else:
            raise ValueError(f"Unknown arm style: {spec['kind']}")
        direction = [round(hand[0] - via[0], 2), round(hand[1] - via[1], 2)]
    arm['lines'] = [path]
    arm['fill'] = None
    arm['handDirection'] = direction


def apply_arm_poses(rig):
    for character in rig:
        poses = POSES.get(character['id'], {})
        for arm in character['arms']:
            spec = poses.get(arm['cls'])
            if spec is not None:
                set_arm_pose(arm, spec)
        if 'carryPlankLift' in poses:
            character['carryPlankLift'] = poses['carryPlankLift']
        for activity, activity_poses in poses.get('activities', {}).items():
            arms = deepcopy(character['arms'])
            for arm in arms:
                spec = activity_poses.get(arm['cls'])
                if spec is not None:
                    set_arm_pose(arm, spec)
            character.setdefault('activityArms', {})[activity] = arms
    return rig


if __name__ == '__main__':
    rig_path = ROOT / 'rig.json'
    rig = json.loads(rig_path.read_text())
    apply_arm_poses(rig)
    rig_path.write_text(json.dumps(rig, separators=(',', ':')))
    print(f'Updated arm poses for {len(POSES)} figures')
