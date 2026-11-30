import os
import sys
import re
import json
import pdfplumber

sys.stdout.reconfigure(encoding='utf-8')

def clean_text(text):
    if not text:
        return ''
    def replace_cid(match):
        cid = int(match.group(1))
        if 344 <= cid <= 353: return str(cid - 344)
        if cid == 201: return '่'
        if cid == 202: return '้'
        if cid == 203: return '๊'
        if cid == 204: return '๋'
        if cid == 205: return '์'
        return chr(cid)
    t = re.sub(r'\(cid:(\d+)\)', replace_cid, text)
    mapping = {
        'Ř': '0', 'ř': '1', 'Ś': '2', 'ś': '3', 'Ŝ': '4',
        'ŝ': '5', 'Ş': '6', 'ş': '7', 'Š': '8', 'š': '9',
        'É': '่', 'Ê': '้', 'Ë': '๊', 'Ì': '๋', 'Í': '์',
        'ั': 'ั', 'ิ': 'ิ', 'ี': 'ี', 'ึ': 'ึ', 'ื': 'ื',
        'ุ': 'ุ', 'ู': 'ู'
    }
    for k, v in mapping.items():
        t = t.replace(k, v)
    return t.strip()

def normalize_thai(text):
    if not text: return ''
    marks = r'[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]'
    text = re.sub(r'([ก-ฮ])\s+(' + marks + ')', r'\1\2', text)
    text = re.sub(r'(' + marks + r')\s+([ก-ฮ])', r'\1\2', text)
    text = text.replace('าํ', 'ำ')
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def clean_cell(cell):
    if not cell:
        return ''
    t = clean_text(cell)
    lines = [normalize_thai(line.strip()) for line in t.split('\n') if line.strip()]
    return '\n'.join(lines)

def match_day(col_text, row_idx=None):
    if col_text:
        c = clean_text(col_text)
        if 'จ' in c: return 'จันทร์'
        if 'อ' in c: return 'อังคาร'
        if 'ธ' in c: return 'พุธ'
        if 'ฤ' in c: return 'พฤหัสฯ'
        if 'ศ' in c: return 'ศุกร์'
    # Fallback to row index if standard 7 rows: [0=header, 1=times, 2=Mon, 3=Tue, 4=Wed, 5=Thu, 6=Fri]
    if row_idx is not None:
        days_by_idx = {2: 'จันทร์', 3: 'อังคาร', 4: 'พุธ', 5: 'พฤหัสฯ', 6: 'ศุกร์'}
        return days_by_idx.get(row_idx)
    return None

def parse_header(header_text):
    clean_h = clean_text(header_text)
    t_id = ''
    t_name = ''
    periods = 0

    m = re.search(r'ช[ื่่เ][ื่อ]*[-–]\s*สกุล\s*([0-9]+)?\s*([^\n\r]+?)(?:จ[ำา\u0e4d\u0e33\s]*นวนคาบ|\n|$)', clean_h)
    if m:
        t_id = m.group(1) or ''
        raw_name = m.group(2).strip()
        m_id = re.match(r'^(\d+)\s*(.*)', raw_name)
        if m_id and not t_id:
            t_id = m_id.group(1)
            raw_name = m_id.group(2).strip()
        t_name = raw_name.strip()
    
    pm = re.search(r'จ[ำา\u0e4d\u0e33\s]*นวนคาบ\s*(\d+)', clean_h)
    if pm:
        periods = int(pm.group(1))

    t_name = normalize_thai(t_name)
    t_name = re.sub(r'\s+จ[าำ]\s*$', '', t_name).strip()
    return t_id, t_name, periods, clean_h

def parse_all():
    upload_dir = r'C:\Users\Windows\.gemini\antigravity\brain\c640f885-6bb3-4997-8f51-2fcb5c85a3de\.user_uploaded'
    teachers = []
    
    files = sorted(os.listdir(upload_dir))
    days_order = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสฯ', 'ศุกร์']

    for fname in files:
        fpath = os.path.join(upload_dir, fname)
        try:
            with pdfplumber.open(fpath) as pdf:
                for pi, page in enumerate(pdf.pages):
                    table_objs = page.find_tables()
                    extracted_tables = page.extract_tables()
                    for ti, table_obj in enumerate(table_objs):
                        if ti >= len(extracted_tables):
                            continue
                        
                        top_y = 0 if ti == 0 else table_objs[ti-1].bbox[3]
                        header_crop = page.crop((0, top_y, page.width, table_obj.bbox[1]))
                        header_text = header_crop.extract_text() or ''
                        
                        t_id, t_name, periods, raw_h = parse_header(header_text)
                        
                        raw_table = extracted_tables[ti]
                        schedule = {d: [''] * 10 for d in days_order}
                        
                        for row_idx, row in enumerate(raw_table):
                            if not row or len(row) < 2:
                                continue
                            
                            matched_day = match_day(row[0], row_idx)
                            if matched_day and matched_day in schedule:
                                for period_idx in range(1, min(len(row), 11)):
                                    cell_val = clean_cell(row[period_idx])
                                    schedule[matched_day][period_idx - 1] = cell_val

                        dept_mapping = {
                            '1': 'กลุ่มสาระฯ ภาษาไทย',
                            '2': 'กลุ่มสาระฯ คณิตศาสตร์',
                            '3': 'กลุ่มสาระฯ วิทยาศาสตร์และเทคโนโลยี',
                            '4': 'กลุ่มสาระฯ สังคมศึกษา ศาสนา และวัฒนธรรม',
                            '5': 'กลุ่มสาระฯ สุขศึกษาและพลศึกษา',
                            '6': 'กลุ่มสาระฯ ศิลปะ',
                            '7': 'กลุ่มสาระฯ การงานอาชีพ / คอมพิวเตอร์',
                            '8': 'กลุ่มสาระฯ ภาษาต่างประเทศ',
                            '9': 'กิจกรรมพัฒนาผู้เรียน / แนะแนว'
                        }
                        dept = dept_mapping.get(t_id[0] if t_id else '', 'ทั่วไป')
                        if t_id == '955':
                            dept = 'กลุ่มสาระฯ ภาษาต่างประเทศ'
                        elif t_id == '956':
                            dept = 'กลุ่มสาระฯ สังคมศึกษา ศาสนา และวัฒนธรรม'
                        elif t_id in ['952', '954', '957']:
                            dept = 'กิจกรรมพัฒนาผู้เรียน (แนะแนว)'
                        
                        teachers.append({
                            'id': t_id,
                            'name': t_name,
                            'periods': periods,
                            'department': dept,
                            'schedule': schedule,
                            'source_file': fname,
                            'page': pi + 1
                        })
        except Exception as e:
            print(f"Error reading {fname}: {e}")
            
    # Deduplicate by ID
    seen = {}
    for t in teachers:
        tid = t['id']
        if tid not in seen:
            seen[tid] = t
        else:
            old_count = sum(1 for d in seen[tid]['schedule'].values() for c in d if c)
            new_count = sum(1 for d in t['schedule'].values() for c in d if c)
            if new_count > old_count:
                seen[tid] = t

    clean_list = list(seen.values())
    clean_list.sort(key=lambda x: int(x['id']) if x['id'].isdigit() else 9999)
    print(f"Total clean teachers: {len(clean_list)}")
    return clean_list

if __name__ == '__main__':
    clean_list = parse_all()
    with open('teachers_clean.json', 'w', encoding='utf-8') as f:
        json.dump(clean_list, f, ensure_ascii=False, indent=2)
    with open('data.js', 'w', encoding='utf-8') as f:
        f.write('// ข้อมูลตารางสอน โรงเรียนพระโขนงพิทยาลัย ภาคเรียนที่ 2 ปีการศึกษา 2569\n')
        f.write('window.TEACHERS_DATA = ' + json.dumps(clean_list, ensure_ascii=False, indent=2) + ';\n')
    print("teachers_clean.json and data.js generated successfully!")
