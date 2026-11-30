import json, re

with open('teachers_clean.json', 'r', encoding='utf-8') as f:
    teachers = json.load(f)

def extract_classroom(cellText):
    if not cellText: return None
    lines = cellText.split('\n')
    for l in lines:
        match = re.search(r'([1-6]\s*/\s*[1-9]|[1-6]\s*ห้อง\s*[1-9])', l)
        if match:
            return match.group(1).replace(' ', '')
    return None

t = teachers[0]
print('Testing teacher:', t['name'])
for d, plist in t['schedule'].items():
    for p_idx, c in enumerate(plist):
        if c:
            cls = extract_classroom(c)
            # Find swaps
            same_class_teachers = []
            for ot in teachers:
                if ot['id'] == t['id']: continue
                for od, oplist in ot['schedule'].items():
                    for op_idx, oc in enumerate(oplist):
                        if oc and extract_classroom(oc) == cls:
                            same_class_teachers.append((ot['name'], od, op_idx))
            print(f"{d} คาบ {p_idx} [{cls}]: {len(same_class_teachers)} same-class slots")
