import json, re

with open('teachers_clean.json', 'r', encoding='utf-8') as f:
    teachers = json.load(f)

DAYS = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสฯ', 'ศุกร์']
PERIOD_TIMES = [
  '08.00-08.30', '08.30-09.20', '09.20-10.10', '10.10-11.00', '11.00-11.50',
  '11.50-12.40', '12.40-13.30', '13.30-14.20', '14.20-15.10', '15.10-16.00'
]

def is_period_free(teacher, day, period_idx):
    if not teacher or day not in teacher['schedule']: return True
    val = teacher['schedule'][day][period_idx] or ''
    return val.strip() == ''

def extract_classroom(cell_text):
    if not cell_text: return None
    for l in cell_text.split('\n'):
        m = re.search(r'([1-6]\s*/\s*[1-9]|[1-6]\s*ห้อง\s*[1-9])', l)
        if m: return m.group(1).replace(' ', '')
    return None

def get_teachers_by_classroom(classroom):
    if not classroom: return []
    res = []
    for t in teachers:
        teaches = False
        periods = []
        for d in DAYS:
            for p_idx, cell in enumerate(t['schedule'].get(d, [])):
                if cell and extract_classroom(cell) == classroom:
                    teaches = True
                    periods.append({'day': d, 'period': p_idx, 'content': cell})
        if teaches:
            res.append({'teacher': t, 'periods': periods})
    return res

# Test every teacher and every period
total_tested = 0
swap_matches_count = 0
give_matches_count = 0

for t in teachers:
    for d in DAYS:
        for p in range(1, 10):
            cell = t['schedule'][d][p]
            if cell and extract_classroom(cell):
                total_tested += 1
                cls = extract_classroom(cell)
                # Test Swap
                same_class = [item for item in get_teachers_by_classroom(cls) if item['teacher']['id'] != t['id']]
                valid_swaps = []
                for item in same_class:
                    tb = item['teacher']
                    if is_period_free(tb, d, p):
                        for slot in item['periods']:
                            if slot['day'] == d and slot['period'] == p: continue
                            if is_period_free(t, slot['day'], slot['period']):
                                valid_swaps.append((tb['name'], slot['day'], slot['period']))
                if valid_swaps:
                    swap_matches_count += 1
                
                # Test Give
                free_t = [other for other in teachers if other['id'] != t['id'] and is_period_free(other, d, p)]
                if free_t:
                    give_matches_count += 1

print(f"Total tested teaching periods: {total_tested}")
print(f"Periods with at least 1 valid swap: {swap_matches_count} ({(swap_matches_count/total_tested)*100:.1f}%)")
print(f"Periods with at least 1 free teacher (give mode): {give_matches_count} ({(give_matches_count/total_tested)*100:.1f}%)")
