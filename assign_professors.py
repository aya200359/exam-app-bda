import mysql.connector
import time
import sys
from collections import defaultdict

DB = dict(
    host="localhost",
    user="root",
    password="bac@2021",
    database="exam_timetabling"
)

start_time = time.time()

conn = None
cur = None

try:
    conn = mysql.connector.connect(**DB)
    cur = conn.cursor(dictionary=True)

    # 1) Load scheduled planning sessions (id_planning) with date + dept
    cur.execute("""
        SELECT
            pe.id_planning,
            c.date,
            f.id_dept
        FROM planning_examens pe
        JOIN examens e    ON e.id_examen = pe.id_examen
        JOIN modules m    ON m.id_module = e.id_module
        JOIN formations f ON f.id_formation = m.id_formation
        JOIN creneaux c   ON c.id_creneau = pe.id_creneau
        ORDER BY c.date
    """)
    planning_rows = cur.fetchall()

    # 2) Professors by dept
    cur.execute("SELECT id_prof, id_dept FROM professeurs")
    professors_by_dept = defaultdict(list)
    for r in cur.fetchall():
        professors_by_dept[r["id_dept"]].append(r["id_prof"])

    # 3) Existing workload per (prof, date)
    cur.execute("""
        SELECT s.id_prof, c.date
        FROM surveillances s
        JOIN planning_examens pe ON pe.id_planning = s.id_planning
        JOIN creneaux c ON c.id_creneau = pe.id_creneau
    """)
    prof_day_count = defaultdict(int)
    for r in cur.fetchall():
        prof_day_count[(r["id_prof"], r["date"])] += 1

    # 4) Assign (simple rule: max 3 surveillances per day)
    inserts = []
    for row in planning_rows:
        pid = row["id_planning"]
        d = row["date"]
        dept = row["id_dept"]

        assigned = False
        for prof_id in professors_by_dept.get(dept, []):
            if prof_day_count[(prof_id, d)] < 3:
                inserts.append((pid, prof_id))
                prof_day_count[(prof_id, d)] += 1
                assigned = True
                break

        if not assigned:
            print(f"⚠️ No professor available for planning {pid} on {d} (dept={dept})")

    # 5) Insert (avoid duplicates with IGNORE)
    cur.executemany("""
        INSERT IGNORE INTO surveillances (id_planning, id_prof)
        VALUES (%s, %s)
    """, inserts)

    conn.commit()

    elapsed = time.time() - start_time
    print("✅ Professor assignment completed")
    print(f"📊 Surveillances created : {len(inserts)}")
    print(f"⏱ Execution time       : {elapsed:.2f} seconds")

except Exception as e:
    print(f"❌ Error: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)
finally:
    try:
        if cur: cur.close()
        if conn: conn.close()
    except:
        pass
